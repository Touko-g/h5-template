#!/usr/bin/env node
// 将 dist/ 上传到七牛 kodo 并刷新 CDN 目录。
// 用法：node scripts/deploy-kodo.js --env dev|prod   (默认 dev)
// 环境变量：QINIU_ACCESS_KEY / QINIU_SECRET_KEY 必填；
//          {DEV|PROD}_KODO_BUCKET 必填；{DEV|PROD}_KODO_CDN_DIR 可选，支持文件或目录 URL；
//          KODO_REGION(默认 z0) / KODO_PREFIX(默认 LimitedEvent/NarutoMatch1201/)
// 启动时会自动加载项目根目录下的 .env.deploy.local
import { Buffer } from 'node:buffer'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import url from 'node:url'
import qiniu from 'qiniu'

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

loadEnvFile(path.join(projectRoot, ".env.deploy.local"));

const deployEnv = parseEnvArg(process.argv);
const envTag = deployEnv.toUpperCase();

const {
  QINIU_ACCESS_KEY,
  QINIU_SECRET_KEY,
  KODO_REGION = "z0",
  KODO_PREFIX = 'h5-template/',
} = process.env;
const KODO_BUCKET =
  process.env[`${envTag}_KODO_BUCKET`] || process.env.KODO_BUCKET;
const KODO_CDN_DIR =
  process.env[`${envTag}_KODO_CDN_DIR`] || process.env.KODO_CDN_DIR || "";

if (!QINIU_ACCESS_KEY || !QINIU_SECRET_KEY || !KODO_BUCKET) {
  console.error(
    `[deploy-kodo] 缺少环境变量 QINIU_ACCESS_KEY / QINIU_SECRET_KEY / ${envTag}_KODO_BUCKET`
  );
  console.error("[deploy-kodo] 请参考 .env.deploy.example 创建 .env.deploy.local");
  process.exit(1);
}

const zoneKey = `Zone_${KODO_REGION}`;
if (!qiniu.zone[zoneKey]) {
  console.error(`[deploy-kodo] 未知的存储区域 KODO_REGION=${KODO_REGION}`);
  process.exit(1);
}

const distDir = path.join(projectRoot, "dist");
if (!fs.existsSync(distDir)) {
  console.error("[deploy-kodo] dist/ 不存在，请先执行 pnpm build");
  process.exit(1);
}

const prefix = `${KODO_PREFIX.replace(/^\/+|\/+$/g, '')}/`
const files = walk(distDir);
if (files.length === 0) {
  console.error("[deploy-kodo] dist/ 为空");
  process.exit(1);
}

const mac = new qiniu.auth.digest.Mac(QINIU_ACCESS_KEY, QINIU_SECRET_KEY);
const config = new qiniu.conf.Config();
config.zone = qiniu.zone[zoneKey];
const formUploader = new qiniu.form_up.FormUploader(config);
const bucketManager = new qiniu.rs.BucketManager(mac, config);

const CONCURRENCY = 8;
const MAX_RETRY = 3;
// 备份目录前缀，上传前把本次会被覆盖的文件复制一份过来
const backupPrefix = `${prefix}back/`
// 本次 dist 对应的 key 集合（hash 资源是新增、不会覆盖旧文件，只有命中的才需备份）
const distKeys = new Set(
  files.map(
    (file) => prefix + path.relative(distDir, file).split(path.sep).join("/")
  )
);
const remoteKeys = await listAllRemote();

if (deployEnv === "prod") {
  await backupExisting(remoteKeys);
} else {
  console.log("[deploy-kodo] 测试环境，跳过备份");
}
console.log(
  `[deploy-kodo] env=${deployEnv} ${files.length} 个文件 → ${KODO_BUCKET}/${prefix} (region=${KODO_REGION})`
);

let succeeded = 0;
const failures = [];

const start = Date.now();
await runWithConcurrency(files, CONCURRENCY, async (file) => {
  const rel = path.relative(distDir, file).split(path.sep).join("/");
  const key = prefix + rel;
  try {
    await uploadWithRetry(file, key);
    succeeded += 1;
    process.stdout.write(`\r[deploy-kodo] 上传中 ${succeeded}/${files.length}`);
  } catch (e) {
    failures.push({ key, err: e.message });
  }
});
process.stdout.write("\n");

const cost = ((Date.now() - start) / 1000).toFixed(1);
console.log(`[deploy-kodo] 上传完成 ${succeeded}/${files.length} 耗时 ${cost}s`);

if (failures.length) {
  console.error(`[deploy-kodo] ${failures.length} 个文件失败：`);
  for (const f of failures) console.error(`  - ${f.key}: ${f.err}`);
  process.exit(1);
}

await removeStaleFiles(remoteKeys.filter((key) => !distKeys.has(key)));

if (KODO_CDN_DIR.trim()) {
  const entries = KODO_CDN_DIR.split(",").map((s) => s.trim()).filter(Boolean);
  await refreshCdn(entries);
} else {
  console.log("[deploy-kodo] 未配置 KODO_CDN_DIR，跳过 CDN 刷新");
}

// ---------- helpers ----------
async function backupExisting(keys) {
  await ensureBackupDir();
  if (keys.length === 0) {
    console.log("[deploy-kodo] 无历史文件，跳过备份");
    return;
  }
  console.log(
    `[deploy-kodo] 备份 ${keys.length} 个历史文件 → ${KODO_BUCKET}/${backupPrefix}`
  );
  let done = 0;
  const fails = [];
  await runWithConcurrency(keys, CONCURRENCY, async (srcKey) => {
    const destKey = backupPrefix + srcKey.slice(prefix.length);
    try {
      await copyWithRetry(srcKey, destKey);
      done += 1;
      process.stdout.write(`\r[deploy-kodo] 备份中 ${done}/${keys.length}`);
    } catch (e) {
      fails.push({ key: srcKey, err: e.message });
    }
  });
  process.stdout.write("\n");
  if (fails.length) {
    console.error(`[deploy-kodo] ${fails.length} 个文件备份失败：`);
    for (const f of fails) console.error(`  - ${f.key}: ${f.err}`);
    process.exit(1);
  }
}

function statKey(key) {
  return new Promise((resolve) => {
    bucketManager.stat(KODO_BUCKET, key, (err, body, info) => {
      if (err) return resolve(false)
      resolve(!!info && info.statusCode === 200)
    });
  });
}

async function ensureBackupDir() {
  // 七牛无真实文件夹，放一个空占位对象即可让目录存在
  if (await statKey(backupPrefix)) return;
  const putPolicy = new qiniu.rs.PutPolicy({
    scope: `${KODO_BUCKET}:${backupPrefix}`,
    insertOnly: 0,
    expires: 3600,
  });
  const token = putPolicy.uploadToken(mac);
  await new Promise((resolve, reject) => {
    formUploader.put(
      token,
      backupPrefix,
      Buffer.alloc(0),
      new qiniu.form_up.PutExtra(),
      (err, body, info) => {
        if (err) return reject(err);
        if (info.statusCode !== 200) {
          return reject(
            new Error(`HTTP ${info.statusCode} ${JSON.stringify(body)}`)
          );
        }
        resolve(body);
      }
    );
  });
  console.log(`[deploy-kodo] 已创建备份目录 ${KODO_BUCKET}/${backupPrefix}`);
}

function listPrefixOnce(marker) {
  return new Promise((resolve, reject) => {
    bucketManager.listPrefix(
      KODO_BUCKET,
      { prefix, limit: 1000, marker },
      (err, body, info) => {
        if (err) return reject(err);
        if (info.statusCode !== 200) {
          return reject(
            new Error(`list HTTP ${info.statusCode} ${JSON.stringify(body)}`)
          );
        }
        resolve(body);
      }
    );
  });
}

async function listAllRemote() {
  const keys = [];
  let marker = "";
  do {
    const body = await listPrefixOnce(marker);
    for (const item of body.items || []) {
      if (item.key.startsWith(backupPrefix)) continue; // 排除备份目录自身
      if (item.key === prefix) continue;
      keys.push(item.key);
    }
    marker = body.marker || "";
  } while (marker);
  return keys;
}

function copyOnce(srcKey, destKey) {
  return new Promise((resolve, reject) => {
    bucketManager.copy(
      KODO_BUCKET,
      srcKey,
      KODO_BUCKET,
      destKey,
      { force: true },
      (err, body, info) => {
        if (err) return reject(err);
        if (info.statusCode !== 200) {
          return reject(
            new Error(`copy HTTP ${info.statusCode} ${JSON.stringify(body)}`)
          );
        }
        resolve(body);
      }
    );
  });
}

async function copyWithRetry(srcKey, destKey) {
  let lastErr;
  for (let i = 0; i < MAX_RETRY; i++) {
    try {
      return await copyOnce(srcKey, destKey);
    } catch (e) {
      lastErr = e;
      await sleep(300 * (i + 1));
    }
  }
  throw lastErr;
}

async function removeStaleFiles(keys) {
  if (keys.length === 0) {
    console.log("[deploy-kodo] 无过期文件需要清理");
    return;
  }
  console.log(`[deploy-kodo] 清理 ${keys.length} 个远端过期文件`);
  let done = 0;
  const fails = [];
  await runWithConcurrency(keys, CONCURRENCY, async (key) => {
    try {
      await deleteWithRetry(key);
      done += 1;
      process.stdout.write(`\r[deploy-kodo] 清理中 ${done}/${keys.length}`);
    } catch (e) {
      fails.push({ key, err: e.message });
    }
  });
  process.stdout.write("\n");
  if (fails.length) {
    console.error(`[deploy-kodo] ${fails.length} 个远端文件清理失败：`);
    for (const f of fails) console.error(`  - ${f.key}: ${f.err}`);
    process.exit(1);
  }
}

function deleteOnce(key) {
  return new Promise((resolve, reject) => {
    bucketManager.delete(KODO_BUCKET, key, (err, body, info) => {
      if (err) return reject(err);
      if (info.statusCode !== 200 && info.statusCode !== 612) {
        return reject(
          new Error(`delete HTTP ${info.statusCode} ${JSON.stringify(body)}`)
        );
      }
      resolve(body);
    });
  });
}

async function deleteWithRetry(key) {
  let lastErr;
  for (let i = 0; i < MAX_RETRY; i++) {
    try {
      return await deleteOnce(key);
    } catch (e) {
      lastErr = e;
      await sleep(300 * (i + 1));
    }
  }
  throw lastErr;
}

function walk(dir) {
  const list = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) list.push(...walk(p));
    else if (entry.isFile()) list.push(p);
  }
  return list;
}

function uploadOnce(file, key) {
  // scope 指定到具体 key 才允许覆盖同名对象
  const putPolicy = new qiniu.rs.PutPolicy({
    scope: `${KODO_BUCKET}:${key}`,
    insertOnly: 0,
    expires: 3600,
  });
  const token = putPolicy.uploadToken(mac);
  return new Promise((resolve, reject) => {
    formUploader.putFile(
      token,
      key,
      file,
      new qiniu.form_up.PutExtra(),
      (err, body, info) => {
        if (err) return reject(err);
        if (info.statusCode !== 200) {
          return reject(
            new Error(`HTTP ${info.statusCode} ${JSON.stringify(body)}`)
          );
        }
        resolve(body);
      }
    );
  });
}

async function uploadWithRetry(file, key) {
  let lastErr;
  for (let i = 0; i < MAX_RETRY; i++) {
    try {
      return await uploadOnce(file, key);
    } catch (e) {
      lastErr = e;
      await sleep(300 * (i + 1));
    }
  }
  throw lastErr;
}

async function runWithConcurrency(items, n, fn) {
  const it = items[Symbol.iterator]();
  const workers = Array.from({ length: n }, async () => {
    for (const item of it) await fn(item);
  });
  await Promise.all(workers);
}

function refreshCdn(entries) {
  return new Promise((resolve, reject) => {
    const cdnManager = new qiniu.cdn.CdnManager(mac);
    const urls = entries.filter((entry) => !entry.endsWith("/"));
    const dirs = entries.filter((entry) => entry.endsWith("/"));
    cdnManager.refreshUrlsAndDirs(urls, dirs, (err, body, info) => {
      if (err) return reject(err);
      if (info.statusCode !== 200) {
        console.error(
          `[deploy-kodo] CDN 刷新失败 HTTP ${info.statusCode}`,
          body
        );
        return reject(new Error("cdn refresh failed"));
      }
      const urlUsed = (body.urlQuotaDay ?? 0) - (body.urlSurplusDay ?? 0);
      const dirUsed = (body.dirQuotaDay ?? 0) - (body.dirSurplusDay ?? 0);
      console.log(
        `[deploy-kodo] CDN 刷新已提交 reqId=${body.requestId} URL 配额=${urlUsed}/${body.urlQuotaDay} 目录配额=${dirUsed}/${body.dirQuotaDay}`
      );
      resolve(body);
    });
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function parseEnvArg(argv) {
  const i = argv.indexOf("--env");
  if (i >= 0 && argv[i + 1]) {
    const v = argv[i + 1].toLowerCase();
    if (v === "dev" || v === "prod") return v;
    console.error(`[deploy-kodo] --env 仅支持 dev|prod，收到 ${argv[i + 1]}`);
    process.exit(1);
  }
  return "dev";
}

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  const txt = fs.readFileSync(file, "utf8");
  for (const line of txt.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 0) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    if (!(k in process.env)) process.env[k] = v;
  }
}
