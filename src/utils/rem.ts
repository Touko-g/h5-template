const MAX_WIDTH = 750
const MIN_WIDTH = 320
const DESIGN_WIDTH = 375

function getRootFontSize(width = globalThis.innerWidth): number {
  const viewportWidth = Math.min(Math.max(width || DESIGN_WIDTH, MIN_WIDTH), MAX_WIDTH)
  return (viewportWidth / DESIGN_WIDTH) * 37.5
}

export function setupRem(): void {
  const apply = (): void => {
    const root = globalThis.document?.documentElement
    if (root) root.style.fontSize = `${getRootFontSize()}px`
  }

  apply()
  globalThis.addEventListener('resize', apply)
  globalThis.addEventListener('pageshow', apply)
}
