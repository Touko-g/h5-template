import type { AxiosError, AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import axios from 'axios'
import { closeToast, showToast } from 'vant'
import { applyActSignature } from './actSign'
import { getSavedToken, STORAGE_TOKEN_KEY } from './token'

export const REQUEST_TOKEN_KEY = 'X-Token'
export { STORAGE_TOKEN_KEY }

interface ApiErrorBody {
  Code?: string
  Msg?: string
  message?: string
}

const request = axios.create({
  baseURL: import.meta.env.VITE_APP_API_BASE_URL || '',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

export function initBaseURL(): void {
  request.defaults.baseURL = import.meta.env.VITE_APP_API_BASE_URL || ''
}

function showTextToast(message: string): void {
  showToast({ type: 'text', message })
}

function errorHandler(error: AxiosError<ApiErrorBody>): Promise<never> {
  closeToast()
  if (axios.isCancel(error)) return Promise.reject(error)

  const message
    = error.response?.data?.Msg
      || error.response?.data?.message
      || error.message
      || '请求失败'
  showTextToast(message)
  return Promise.reject(error.response?.data || error)
}

function requestHandler(config: InternalAxiosRequestConfig): InternalAxiosRequestConfig {
  applyActSignature(config)
  const token = getSavedToken()
  if (token) config.headers.set(REQUEST_TOKEN_KEY, token)
  return config
}

function responseHandler(response: AxiosResponse): AxiosResponse | Promise<never> {
  closeToast()

  const data = response.data
  if (data && Object.prototype.hasOwnProperty.call(data, 'Code') && data.Code !== '8000' && data.Code !== '6000') {
    showTextToast(data.Msg || '请求失败')
    return Promise.reject(data)
  }

  if (data && (data.Data || data.Result)) {
    return { ...data, Result: data.Data || data.Result } as AxiosResponse
  }

  return data as AxiosResponse
}

request.interceptors.request.use(requestHandler, errorHandler)
request.interceptors.response.use(responseHandler, errorHandler)

export default request
