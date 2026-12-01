export const STORAGE_TOKEN_KEY = 'token'

const TOKEN_QUERY_KEYS = ['token', 'Token', 'x-token', 'X-TOKEN']
const APP_UA_TOKEN_PATTERN = /enen\/([^;\s]+)/i

function pickTokenFromSearch(search: string): string {
  if (!search) return ''

  const params = new URLSearchParams(search.replace(/^\?/, ''))
  for (const key of TOKEN_QUERY_KEYS) {
    const value = params.get(key)?.trim()
    if (value) return value
  }
  return ''
}

function pickTokenFromHash(hash: string): string {
  const query = hash.split('?')[1]
  return query ? pickTokenFromSearch(query) : ''
}

function pickTokenFromUserAgent(userAgent: string): string {
  return userAgent.match(APP_UA_TOKEN_PATTERN)?.[1]?.trim() || ''
}

export function saveToken(token: unknown, storage: Storage = globalThis.sessionStorage): void {
  const value = token != null ? String(token).trim() : ''
  if (value) storage.setItem(STORAGE_TOKEN_KEY, value)
}

export function getSavedToken(storage: Storage = globalThis.sessionStorage): string {
  return storage.getItem(STORAGE_TOKEN_KEY)?.trim() || ''
}

interface InitTokenOptions {
  isDev?: boolean
  location?: Location
  userAgent?: string
  storage?: Storage
}

export function initToken({
  isDev = import.meta.env.DEV,
  location = globalThis.location,
  userAgent = globalThis.navigator?.userAgent || '',
  storage = globalThis.sessionStorage,
}: InitTokenOptions = {}): string {
  const token
    = pickTokenFromHash(location.hash)
      || pickTokenFromSearch(location.search)
      || pickTokenFromUserAgent(userAgent)

  if (token) {
    saveToken(token, storage)
    return token
  }

  if (isDev) {
    const devToken = import.meta.env.VITE_DEV_DEFAULT_TOKEN?.trim()
    if (devToken) saveToken(devToken, storage)
  }

  return getSavedToken(storage)
}
