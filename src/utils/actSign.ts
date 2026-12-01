import type { InternalAxiosRequestConfig } from 'axios'
import { Base64 } from 'js-base64'
import sha1 from 'sha1'

export const ACT_SIGNATURE_HEADER = 'ActSignature'

const ACT_DEVICE_STORAGE_KEY = 'h5_act_device_id'
const ACT_API_PREFIX = '/act/'
const ACT_BUNDLE_ID = 'cn.meetalk.enen'
const ACT_DEVICE_ID_FALLBACK = 'h5_device'

function getActSignKey(): string {
  return import.meta.env.VITE_ACT_SIGN_KEY?.trim() || ''
}

export function isActSignEnabled(): boolean {
  return getActSignKey() !== ''
}

export function isActApiRequest(url?: string): boolean {
  return typeof url === 'string' && url.startsWith(ACT_API_PREFIX)
}

function getActDeviceId(): string {
  try {
    const saved = localStorage.getItem(ACT_DEVICE_STORAGE_KEY)
    if (saved) return saved

    const deviceId = `h5_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
    localStorage.setItem(ACT_DEVICE_STORAGE_KEY, deviceId)
    return deviceId
  }
  catch {
    return ACT_DEVICE_ID_FALLBACK
  }
}

function buildActSignHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    DeviceId: getActDeviceId(),
    Platform: 'H5',
    MarketChannel: 'GUANFANG',
    DeviceModel: 'H5',
    ApiVersionNum: '44',
    TimeStamp: `${Date.now()}`,
    BundleId: ACT_BUNDLE_ID,
    OsVersion: '10',
  }

  const clientVersion = import.meta.env.VITE_APP_ACT_CLIENT_VERSION?.trim()
  if (clientVersion) headers.ClientVersion = `v${clientVersion}`

  return headers
}

function buildActSignPayload(config: InternalAxiosRequestConfig, headers: Record<string, string>): Record<string, unknown> {
  const payload: Record<string, unknown> = { ...headers }
  const data = config.data

  if (data && typeof data === 'object' && !Array.isArray(data)) {
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      if (value !== null && value !== undefined && value !== '') payload[key] = value
    }
  }

  return payload
}

function signValue(values: unknown[], signKey: string): string {
  const parts = values.map(value => Base64.encode(String(value)))
  parts.push(signKey)
  return sha1(parts.join(''))
}

export function applyActSignature(config: InternalAxiosRequestConfig): InternalAxiosRequestConfig {
  const signKey = getActSignKey()
  if (!signKey || !isActApiRequest(config.url)) return config

  const headers = buildActSignHeaders()
  const payload = buildActSignPayload(config, headers)
  const keys = Object.keys(payload).sort()
  const signature = signValue(keys.map(key => payload[key]), signKey)

  for (const [key, value] of Object.entries(headers)) {
    config.headers.set(key, value)
  }
  config.headers.set(ACT_SIGNATURE_HEADER, signature)

  if (import.meta.env.VITE_ACT_SIGN_DEBUG === '1') {
    console.warn('[actSign]', {
      url: config.url,
      fields: Object.fromEntries(keys.map(key => [key, payload[key]])),
      signature,
    })
  }

  return config
}
