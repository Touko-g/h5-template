const isIOS = (userAgent = globalThis.navigator?.userAgent || ''): boolean =>
  /iPhone|iPad|iPod|iOS/i.test(userAgent)

const isMobileUserAgent = (userAgent = globalThis.navigator?.userAgent || ''): boolean =>
  /Mobile|Android|iPhone|iPad|iPod|HarmonyOS/i.test(userAgent)

export function getStatusBarHeight(userAgent = globalThis.navigator?.userAgent || ''): number {
  return isIOS(userAgent) ? 44 : 0
}

interface SafeAreaOptions {
  target?: HTMLElement
  userAgent?: string
}

export function setupSafeAreaVars({
  target = globalThis.document?.documentElement,
  userAgent = globalThis.navigator?.userAgent || '',
}: SafeAreaOptions = {}): void {
  if (!target) return

  const statusBar = getStatusBarHeight(userAgent)
  const navBar = isMobileUserAgent(userAgent) ? statusBar + 44 : 44

  target.style.setProperty('--app-status-bar-height', `${statusBar}px`)
  target.style.setProperty('--app-nav-bar-height', `${navBar}px`)
  target.style.setProperty('--app-safe-bottom', 'env(safe-area-inset-bottom, 0px)')
}
