#!/usr/bin/env node
// 将 dist/ 上传到腾讯云 COS。
// 用法：node scripts/deploy-cos.js --env dev|prod（默认 dev）
// 环境变量：TENCENT_SECRET_ID / TENCENT_SECRET_KEY / COS_REGION 必填；
//          {DEV|PROD}_COS_BUCKET 必填；
//          COS_PREFIX 可选，默认 LimitedEvent/NarutoMatch1201/
// 启动时会自动加载项目根目录下的 .env.deploy.local
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import url from 'node:url'
import COS from 'cos-nodejs-sdk-v5'

const __dirname = path.dirname(url.fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, '..')

loadEnvFile(path.join(projectRoot, '.env.deploy.local'))

const deployEnv = parseEnvArg(process.argv)
const envTag = deployEnv.toUpperCase()
const {
	TENCENT_SECRET_ID,
	TENCENT_SECRET_KEY,
	COS_REGION,
	COS_PREFIX = 'h5-template/',
} = process.env
const COS_BUCKET = process.env[`${envTag}_COS_BUCKET`]

if (!TENCENT_SECRET_ID || !TENCENT_SECRET_KEY || !COS_BUCKET || !COS_REGION) {
	console.error(
		`[deploy-cos] 缺少环境变量 TENCENT_SECRET_ID / TENCENT_SECRET_KEY / COS_REGION / ${envTag}_COS_BUCKET`,
	)
	console.error(
		'[deploy-cos] 请参考 .env.deploy.example 配置 .env.deploy.local',
	)
	process.exit(1)
}

const distDir = path.join(projectRoot, 'dist')
if (!fs.existsSync(distDir)) {
	console.error('[deploy-cos] dist/ 不存在，请先执行 pnpm build')
	process.exit(1)
}

const normalizedPrefix = COS_PREFIX.trim().replace(/^\/+|\/+$/g, '')
const prefix = normalizedPrefix ? `${normalizedPrefix}/` : ''
const files = walk(distDir)

if (files.length === 0) {
	console.error('[deploy-cos] dist/ 为空')
	process.exit(1)
}

const cos = new COS({
	SecretId: TENCENT_SECRET_ID,
	SecretKey: TENCENT_SECRET_KEY,
})
const CONCURRENCY = 8
const MAX_RETRY = 3
let succeeded = 0
const failures = []

console.log(
	`[deploy-cos] env=${deployEnv} ${files.length} 个文件 → ${COS_BUCKET}/${prefix} (region=${COS_REGION})`,
)

const start = Date.now()
await runWithConcurrency(files, CONCURRENCY, async (file) => {
	const relativePath = path.relative(distDir, file).split(path.sep).join('/')
	const key = prefix + relativePath

	try {
		await uploadWithRetry(file, key)
		succeeded += 1
		process.stdout.write(`\r[deploy-cos] 上传中 ${succeeded}/${files.length}`)
	} catch (error) {
		failures.push({ key, error: error.message })
	}
})
process.stdout.write('\n')

const cost = ((Date.now() - start) / 1000).toFixed(1)
console.log(`[deploy-cos] 上传完成 ${succeeded}/${files.length} 耗时 ${cost}s`)

if (failures.length) {
	console.error(`[deploy-cos] ${failures.length} 个文件失败：`)
	for (const failure of failures) {
		console.error(`  - ${failure.key}: ${failure.error}`)
	}
	process.exit(1)
}

function walk(directory) {
	const files = []

	for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
		const filePath = path.join(directory, entry.name)
		if (entry.isDirectory()) files.push(...walk(filePath))
		else if (entry.isFile()) files.push(filePath)
	}

	return files
}

function uploadOnce(file, key) {
	const { size } = fs.statSync(file)

	return new Promise((resolve, reject) => {
		cos.putObject(
			{
				Bucket: COS_BUCKET,
				Region: COS_REGION,
				Key: key,
				Body: fs.createReadStream(file),
				ContentLength: size,
			},
			(error, data) => {
				if (error) return reject(error)
				resolve(data)
			},
		)
	})
}

async function uploadWithRetry(file, key) {
	let lastError

	for (let attempt = 0; attempt < MAX_RETRY; attempt += 1) {
		try {
			return await uploadOnce(file, key)
		} catch (error) {
			lastError = error
			await sleep(300 * (attempt + 1))
		}
	}

	throw lastError
}

async function runWithConcurrency(items, concurrency, operation) {
	const iterator = items[Symbol.iterator]()
	const workers = Array.from({ length: concurrency }, async () => {
		for (const item of iterator) await operation(item)
	})
	await Promise.all(workers)
}

function sleep(milliseconds) {
	return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

function parseEnvArg(argv) {
	const envArgIndex = argv.indexOf('--env')
	if (envArgIndex < 0) return 'dev'

	const env = argv[envArgIndex + 1]?.toLowerCase()
	if (env === 'dev' || env === 'prod') return env

	console.error(
		`[deploy-cos] --env 仅支持 dev|prod，收到 ${argv[envArgIndex + 1] || '空值'}`,
	)
	process.exit(1)
}

function loadEnvFile(file) {
	if (!fs.existsSync(file)) return

	const content = fs.readFileSync(file, 'utf8')
	for (const line of content.split('\n')) {
		const trimmedLine = line.trim()
		if (!trimmedLine || trimmedLine.startsWith('#')) continue

		const separatorIndex = trimmedLine.indexOf('=')
		if (separatorIndex < 0) continue

		const key = trimmedLine.slice(0, separatorIndex).trim()
		let value = trimmedLine.slice(separatorIndex + 1).trim()

		if (
			(value.startsWith('"') && value.endsWith('"')) ||
			(value.startsWith("'") && value.endsWith("'"))
		) {
			value = value.slice(1, -1)
		}

		if (!(key in process.env)) process.env[key] = value
	}
}
