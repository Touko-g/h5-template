import { setupWebViewJavascriptBridge } from './webview'

function dispatchCallback(callbackName: string | undefined, result: unknown): void {
  if (!callbackName) return

  const handler = (window as unknown as Record<string, unknown>)[callbackName]
  if (typeof handler === 'function') handler(result)
}

function getClientMethod(action: string): ((...args: unknown[]) => void) | undefined {
  const client = window.client as Record<string, unknown> | undefined
  const method = client?.[action]
  if (typeof method !== 'function') return undefined
  return (method as (...args: unknown[]) => void).bind(client)
}

// Android 通道：回调名作为第二个参数交给原生，原生再回调 window[callbackName]
function callClient(action: string, payload: unknown, callbackName?: string): boolean {
  const method = getClientMethod(action)
  if (!method) return false

  if (callbackName) method(JSON.stringify(payload), callbackName)
  else method(JSON.stringify(payload))
  return true
}

// 封装调用 iOS App 方法
function callIosApp(fname: string, data: unknown = {}, callbackName?: string): boolean {
  if (window.client) return callClient(fname, data, callbackName)

  setupWebViewJavascriptBridge((bridge) => {
    if (callbackName) {
      bridge.registerHandler(callbackName, (responseData, responseCallback) => {
        dispatchCallback(callbackName, responseData)
        responseCallback?.({ success: true })
      })
    }
    bridge.callHandler(fname, data, (response) => {
      dispatchCallback(callbackName, response)
    })
  })
  return true
}

function getYppJsBridge(): YppJsBridge | null {
  return window._YPP_JS_BRIDGE_ || window.YPP_JS_BRIDGE || null
}

function isHarmonyUA(ua: string): boolean {
  return /harmonyos|openharmony|arkweb/i.test(ua)
}

function isAndroidUA(ua: string): boolean {
  return /Android|Linux/i.test(ua)
}

function isIosUA(ua: string): boolean {
  return /\(i[^;]+;(?: U;)? CPU.+Mac OS X/.test(ua)
}

// 调用前检测对应端是否具备桥方法，避免无桥时创建出孤立的业务单
export function canSendMessageToApp(action: string): boolean {
  const ua = navigator.userAgent

  if (isHarmonyUA(ua)) {
    const ypp = getYppJsBridge()
    if (ypp && typeof ypp.call === 'function') return true
    return Boolean(window.client && typeof window.client[action] === 'function')
  }

  if (isAndroidUA(ua)) {
    return Boolean(window.client && typeof window.client[action] === 'function')
  }

  if (isIosUA(ua)) {
    return Boolean(
      (window.client && typeof window.client[action] === 'function')
      || window.WebViewJavascriptBridge
      || window.WVJBCallbacks,
    )
  }

  return false
}

function waitMs(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export interface WaitForAppOptions {
  timeoutMs?: number
  intervalMs?: number
}

// 桥对象由原生异步注入（鸿蒙 YPP 文档桥最明显），轮询等待避免把「未注入」误判成「不在 App 内」
export async function waitForSendMessageToApp(
  action: string,
  { timeoutMs = 800, intervalMs = 50 }: WaitForAppOptions = {},
): Promise<boolean> {
  if (canSendMessageToApp(action)) return true

  const startedAt = Date.now()
  while (Date.now() - startedAt < timeoutMs) {
    await waitMs(intervalMs)
    if (canSendMessageToApp(action)) return true
  }

  return false
}

export function sendMessageToApp(action: string, payload: unknown = {}, callbackName?: string): boolean {
  const ua = navigator.userAgent
  const isHarmony = isHarmonyUA(ua)
  const isAndroid = isAndroidUA(ua)
  const isIos = isIosUA(ua)

  if (isHarmony) {
    // 鸿蒙优先 YPP 文档桥，部分版本仍注入 window.client
    const ypp = getYppJsBridge()
    if (ypp && typeof ypp.call === 'function') {
      ypp.call(action, payload, result => dispatchCallback(callbackName, result), true)
      return true
    }
    if (callClient(action, payload, callbackName)) return true
    console.warn('鸿蒙桥不存在:', action)
    return false
  }

  if (isAndroid) {
    if (callClient(action, payload, callbackName)) return true
    console.warn('Android client 方法不存在:', action)
    return false
  }

  if (isIos) return callIosApp(action, payload, callbackName)

  console.warn('非 App 环境，不支持发送消息')
  return false
}
