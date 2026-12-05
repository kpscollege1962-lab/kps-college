import axios from 'axios'
import APP_CONFIG from './config'
import { getAccessToken } from './token'
import { absolutizeUploads } from './assetUrl'

const api = axios.create({
  baseURL: APP_CONFIG.API_BASE_URL,
  timeout: 15000,
  withCredentials: false,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
})

// Attach bearer token on every request
api.interceptors.request.use(
  (config) => {
    const token = getAccessToken()
    if (token) config.headers.Authorization = `Bearer ${token}`
    return config
  },
  (error) => Promise.reject(error)
)

// Links to uploaded files ("/uploads/...") in every answer point at the backend's own address,
// so pictures and files load wherever the API works (see lib/assetUrl.js).
api.interceptors.response.use((response) => {
  if (response?.data && typeof response.data === 'object') absolutizeUploads(response.data)
  return response
})

export default api
