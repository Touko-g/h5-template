# H5 模板

Vue 3 + Vite + Vant 4 + TypeScript 的移动端 H5 空白脚手架。默认页面保持空白，只保留项目运行、请求、App 桥接和部署能力，按业务需要直接开发。

## 技术栈

- Vue 3 `<script setup>` + TypeScript
- Vite 8
- Vant 4（已配置自动按需引入）
- vue-router 4（hash 模式，适配 App 内嵌 WebView）
- axios（统一 `Code` 判断、`Data`/`Result` 归一化、`X-Token` 透传）
- less + postcss-pxtorem（375 设计稿，rootValue 37.5）
- ESLint（@antfu/eslint-config）

## 快速开始

```bash
pnpm install
pnpm dev        # 默认 8090 端口
pnpm typecheck  # vue-tsc 类型检查
pnpm build      # 类型检查 + 构建
pnpm lint
```

Node 版本要求见 `package.json` 的 `engines`（^22.18.0 || >=24.12.0）。

## 目录结构

```text
src/
  assets/      字体等静态资源
  composables/ 组合式函数（返回导航）
  pages/       页面（默认空白页）
  router/      路由与 WebView 关闭兜底
  styles/      全局样式与 reset
  utils/       rem、安全区、token、请求、活动验签、WebView、App 桥、数值格式化
scripts/       双云部署脚本（Kodo / COS）
```

默认路由 `/` 指向 `src/pages/HomePage.vue`，页面不包含任何内容。新增页面时在 `src/pages/` 下创建组件，并在 `src/router/index.ts` 注册。

## App 桥接

- `src/utils/callApp.ts`：鸿蒙 / Android / iOS 统一发送 App 消息，包含桥可用性探测和异步注入轮询。

```ts
import { sendMessageToApp, waitForSendMessageToApp } from '@/utils/callApp'

if (await waitForSendMessageToApp('someAction')) {
  sendMessageToApp('someAction', { key: 'value' })
}
```

- `src/composables/useBackNavigation.ts`：返回能力，优先历史返回，其次关闭原生 WebView，页面里按需接入。

```ts
import { useBackNavigation } from '@/composables/useBackNavigation'

const { canGoBack, onBack } = useBackNavigation()
```

## 字体

- 字体文件在 `src/assets/font/`，按字体族分目录：`alibaba-puhuiti/`、`alimama-shuhei/`
- `src/styles/font.less` 声明 `@font-face`，由 `src/styles/app.less` 引入
- `--font-family-base`：正文默认字体（阿里巴巴普惠体 400 / 500 / 700）
- `--font-family-display`：标题、数字等展示字体（阿里妈妈数黑体 Bold）

## 数值格式化

`src/utils/format.ts`：

- 不四舍五入，截断保留两位小数并去掉末尾 0
- `≥1000` 用 `k`（÷1000），`≥1000000` 用 `w`（÷10000）
- `<1000` 整数原样；空值 / NaN 显示 `--`
- 示例：`1234 → 1.23k`、`1500 → 1.5k`、`999999 → 999.99k`、`1234567 → 123.45w`、`0 → 0`

## 部署

### 静态托管

- `VITE_APP_PUBLIC_PATH` 控制构建资源前缀，部署到 CDN 子目录时填对应路径（如 `/h5-template/`）。
- 构建产物在 `dist/`，可直接上传静态托管。

### 双云脚本（可选）

内置 Kodo（七牛）+ COS（腾讯云）部署脚本：

```bash
cp .env.deploy.example .env.deploy.local   # 填入真实凭据，该文件不会提交

pnpm deploy:dev        # 构建 + 上传 Kodo 和 COS（测试目标）
pnpm deploy:prod       # 构建 + 上传 Kodo 和 COS（正式目标）
pnpm deploy:cos:dev    # 只传 COS（测试目标）
pnpm deploy:cos:prod   # 只传 COS（正式目标）
```

说明：

- `dev` / `prod` 只决定目标 bucket 与 CDN 刷新地址，构建统一走 `pnpm build`（production 模式）。
- 测试与正式 API 地址不同时，构建前用 `VITE_APP_API_BASE_URL` 覆盖。
- `KODO_PREFIX` / `COS_PREFIX` 默认 `h5-template/`，复制项目后要改成实际路径，避免覆盖其他项目文件。
- 正式环境部署 Kodo 前会自动把将被覆盖的文件备份到同前缀的 `back/` 目录。

## Token 约定

- 从 URL query / hash query 的 `token`、`Token`、`x-token`、`X-TOKEN` 读取
- 兼容 App UA 中的 `enen/<token>` 格式
- 存入 `sessionStorage`，请求时以 `X-Token` 透传
- 本仓库不内置任何默认 token

## 活动验签（可选）

仅 `/act/` 开头的请求参与验签；未配置 `VITE_ACT_SIGN_KEY` 时完全跳过，通用项目无需关心。

- `VITE_ACT_SIGN_KEY`：签名密钥，留空即关闭
- `VITE_APP_ACT_CLIENT_VERSION`：客户端版本号（不含 `v`），以 `ClientVersion: v<版本>` 参与签名
- `VITE_ACT_SIGN_DEBUG=1`：控制台打印参与签名的字段

签名流程：构造公共头（`DeviceId`、`Platform`、`MarketChannel`、`DeviceModel`、`ApiVersionNum`、`TimeStamp`、`BundleId`、`OsVersion` 及可选的 `ClientVersion`），合并 JSON body 中的非空字段，按 key 排序后逐个 Base64，追加密钥并计算 sha1，写入 `ActSignature`。

`X-Token` 在验签之后写入，不参与签名；GET query 也不参与，活动接口参数请放在 JSON body 中。
