import type { Ref } from 'vue'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { setupWebViewJavascriptBridge } from '@/utils/webview'

function hasNativeBackHandler(): boolean {
  const client = window.client
  if (typeof client?.closeViewForJS === 'function') return true
  if (typeof window.WebViewJavascriptBridge?.callHandler === 'function') return true

  const userAgent = window.navigator?.userAgent || ''
  const isIos = /iPhone|iPad|iPod/i.test(userAgent)
  return isIos && (/enen/i.test(userAgent) || Boolean(window.WVJBCallbacks))
}

function closeNativeWebView(): boolean {
  const client = window.client
  if (typeof client?.closeViewForJS === 'function') {
    client.closeViewForJS()
    return true
  }

  if (typeof window.WebViewJavascriptBridge?.callHandler === 'function') {
    window.WebViewJavascriptBridge.callHandler('closeViewForJS', {})
    return true
  }

  const userAgent = window.navigator?.userAgent || ''
  const isIos = /iPhone|iPad|iPod/i.test(userAgent)
  const isAppWebView = /enen/i.test(userAgent) || Boolean(window.WVJBCallbacks)
  if (isIos && isAppWebView) {
    setupWebViewJavascriptBridge((bridge) => {
      bridge.callHandler('closeViewForJS', {})
    })
    return true
  }

  return false
}

export interface BackNavigation {
  canGoBack: Ref<boolean>
  onBack: () => void
}

export function useBackNavigation(): BackNavigation {
  const canGoBack = ref(false)

  function updateCanGoBack(): void {
    if (typeof window === 'undefined') return

    canGoBack.value
      = hasNativeBackHandler()
        || window.history.length > 1
        || Boolean(window.opener && !window.opener.closed)
  }

  function onBack(): void {
    if (typeof window === 'undefined') return

    // 优先使用历史记录返回；无法返回时交给原生关闭 WebView
    if (window.history.length > 1) {
      window.history.back()
      return
    }

    if (closeNativeWebView()) return

    // 兜底兼容由脚本打开的桌面窗口；普通浏览器中 window.close() 会自动无效
    window.close()
  }

  onMounted(() => {
    updateCanGoBack()
    window.addEventListener('popstate', updateCanGoBack)
    window.addEventListener('hashchange', updateCanGoBack)
    window.addEventListener('pageshow', updateCanGoBack)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('popstate', updateCanGoBack)
    window.removeEventListener('hashchange', updateCanGoBack)
    window.removeEventListener('pageshow', updateCanGoBack)
  })

  return {
    canGoBack,
    onBack,
  }
}
