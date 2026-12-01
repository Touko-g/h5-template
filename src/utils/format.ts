const UNIT_K = 1000
const UNIT_WAN = 10000
const K_THRESHOLD = 1000
const WAN_THRESHOLD = 1000000

function truncate(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.trunc(value * factor) / factor
}

function stripTrailingZeros(value: number): string {
  return String(Number(value.toFixed(2)))
}

export function formatScore(value: unknown): string {
  if (value == null) return '--'

  const raw = typeof value === 'number' ? value : String(value).trim()
  if (raw === '') return '--'

  const n = typeof raw === 'number' ? raw : Number(raw.replace(/,/g, ''))
  if (!Number.isFinite(n)) return '--'

  const abs = Math.abs(n)
  if (abs >= WAN_THRESHOLD) return `${stripTrailingZeros(truncate(n / UNIT_WAN, 2))}w`
  if (abs >= K_THRESHOLD) return `${stripTrailingZeros(truncate(n / UNIT_K, 2))}k`
  return stripTrailingZeros(truncate(n, 2))
}
