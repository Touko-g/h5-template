type BridgeCallback = (bridge: NonNullable<Window['WebViewJavascriptBridge']>) => void

export function setupWebViewJavascriptBridge(callback: BridgeCallback): void {
  if (window.WebViewJavascriptBridge) {
    callback(window.WebViewJavascriptBridge)
    return
  }

  if (window.WVJBCallbacks) {
    window.WVJBCallbacks.push(callback)
    return
  }

  window.WVJBCallbacks = [callback]
  const iframe = document.createElement('iframe')
  iframe.style.display = 'none'
  iframe.src = 'wvjbscheme://__BRIDGE_LOADED__'
  document.documentElement.appendChild(iframe)
  setTimeout(() => {
    document.documentElement.removeChild(iframe)
  }, 0)
}

function callIosApp(name: string, data: unknown, callback: string): void {
  const client = window.client as Record<string, unknown> | undefined
  if (client && typeof client[name] === 'function') {
    ;(client[name] as (payload: string) => void)(JSON.stringify(data))
    return
  }

  setupWebViewJavascriptBridge((bridge) => {
    bridge.registerHandler(callback, () => {})
    bridge.callHandler(name, data, () => {})
  })
}

interface CloseWebviewOptions {
  userAgent?: string
  client?: Window['client']
}

export function closeWebview({
  userAgent = globalThis.navigator?.userAgent || '',
  client = globalThis.window?.client,
}: CloseWebviewOptions = {}): void {
  const isAndroid = userAgent.includes('Android') || userAgent.includes('Linux')
  const isIos = /\(i[^;]+;(?: U;)? CPU.+Mac OS X/.test(userAgent) || /iPhone|iPad|iPod/i.test(userAgent)

  if (isAndroid && client?.closeViewForJS) {
    client.closeViewForJS()
    return
  }

  if (isIos) callIosApp('closeViewForJS', {}, 'jumpToWYCallback')
}
