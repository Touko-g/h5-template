export const STORAGE_TOKEN_KEY = 'token'

const TOKEN_QUERY_KEYS = ['token', 'Token', 'x-token', 'X-TOKEN']
/* App UA 形如 enen/<token>/<安全区高度>，token 只取第一段 */
const APP_UA_TOKEN_MARKER = 'enen/'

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
  const index = userAgent.indexOf(APP_UA_TOKEN_MARKER)
  if (index < 0) return ''
  return userAgent.slice(index + APP_UA_TOKEN_MARKER.length).split(' ')[0].split('/')[0].trim()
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
