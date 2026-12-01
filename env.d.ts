/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_API_BASE_URL?: string
  readonly VITE_APP_PUBLIC_PATH?: string
  readonly VITE_APP_PROXY_TARGET?: string
  readonly VITE_DEV_DEFAULT_TOKEN?: string
  readonly VITE_ACT_SIGN_KEY?: string
  readonly VITE_APP_ACT_CLIENT_VERSION?: string
  readonly VITE_ACT_SIGN_DEBUG?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

interface YppJsBridge {
  call: (action: string, payload: unknown, callback?: (result: unknown) => void, ...rest: unknown[]) => void
}

interface Window {
  WebViewJavascriptBridge?: {
    callHandler: (name: string, data?: unknown, callback?: (response: unknown) => void) => void
    registerHandler: (name: string, handler: (data: unknown, responseCallback?: (response: unknown) => void) => void) => void
  }
  WVJBCallbacks?: Array<(bridge: NonNullable<Window['WebViewJavascriptBridge']>) => void>
  client?: {
    closeViewForJS?: () => void
    [key: string]: unknown
  }
  _YPP_JS_BRIDGE_?: YppJsBridge
  YPP_JS_BRIDGE?: YppJsBridge
}
