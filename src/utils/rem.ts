const MAX_WIDTH = 750
const DESIGN_WIDTH = 375

function getRootFontSize(width = globalThis.innerWidth): number {
  /* 不设最小宽度：窄窗口也按真实宽度等比缩放，避免按 320 排布后被裁切 */
  const viewportWidth = Math.min(width || DESIGN_WIDTH, MAX_WIDTH)
  return (viewportWidth / DESIGN_WIDTH) * 37.5
}

export function setupRem(): void {
  const apply = (): void => {
    const root = globalThis.document?.documentElement
    /* clientWidth 不含滚动条宽度，避免纵向滚动条把根字号撑大导致横向溢出 */
    const width = root?.clientWidth || globalThis.innerWidth
    if (root) root.style.fontSize = `${getRootFontSize(width)}px`
  }

  apply()
  globalThis.addEventListener('resize', apply)
  globalThis.addEventListener('pageshow', apply)
}
