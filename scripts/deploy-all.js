#!/usr/bin/env node
// 构建完成后，依次部署七牛 Kodo 和腾讯云 COS。
// 用法：node scripts/deploy-all.js --env dev|prod（默认 dev）
import { spawn } from 'node:child_process'
import path from 'node:path'
import process from 'node:process'
import url from 'node:url'

const scriptPath = url.fileURLToPath(import.meta.url)
const scriptDirectory = path.dirname(scriptPath)
const DEPLOY_TARGETS = [
	{ name: '七牛 Kodo', script: 'deploy-kodo.js' },
	{ name: '腾讯 COS', script: 'deploy-cos.js' },
]

export async function deployAll(deployEnv, runner = runScript) {
	const failures = []

	console.log(`[deploy-all] env=${deployEnv} 开始双云部署`)

	for (const target of DEPLOY_TARGETS) {
		console.log(`[deploy-all] 开始部署 ${target.name}`)

		let exitCode
		try {
			exitCode = await runner(target, deployEnv)
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error)
			console.error(`[deploy-all] ${target.name} 启动失败：${message}`)
			exitCode = 1
		}

		if (exitCode === 0) {
			console.log(`[deploy-all] ${target.name} 部署成功`)
		} else {
			console.error(`[deploy-all] ${target.name} 部署失败，退出码 ${exitCode}`)
			failures.push({ name: target.name, exitCode })
		}
	}

	if (failures.length) {
		console.error(
			`[deploy-all] 双云部署结束，${failures.length}/${DEPLOY_TARGETS.length} 个平台失败：`,
		)
		for (const failure of failures) {
			console.error(`  - ${failure.name}: 退出码 ${failure.exitCode}`)
		}
		return 1
	}

	console.log('[deploy-all] 双云部署全部完成')
	return 0
}

function runScript(target, deployEnv) {
	return new Promise((resolve) => {
		const child = spawn(
			process.execPath,
			[path.join(scriptDirectory, target.script), '--env', deployEnv],
			{ stdio: 'inherit' },
		)
		let settled = false

		const finish = (exitCode) => {
			if (settled) return
			settled = true
			resolve(exitCode)
		}

		child.once('error', (error) => {
			console.error(`[deploy-all] 无法启动 ${target.name}：${error.message}`)
			finish(1)
		})
		child.once('close', (exitCode, signal) => {
			if (signal) {
				console.error(`[deploy-all] ${target.name} 被信号 ${signal} 终止`)
			}
			finish(exitCode ?? 1)
		})
	})
}

function parseEnvArg(argv) {
	const envArgIndex = argv.indexOf('--env')
	if (envArgIndex < 0) return 'dev'

	const env = argv[envArgIndex + 1]?.toLowerCase()
	if (env === 'dev' || env === 'prod') return env

	console.error(
		`[deploy-all] --env 仅支持 dev|prod，收到 ${argv[envArgIndex + 1] || '空值'}`,
	)
	process.exit(1)
}

const isMainModule =
	process.argv[1] && path.resolve(process.argv[1]) === scriptPath

if (isMainModule) {
	process.exitCode = await deployAll(parseEnvArg(process.argv))
}
