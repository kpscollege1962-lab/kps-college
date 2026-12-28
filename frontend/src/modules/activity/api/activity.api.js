import api from '@/lib/api'

export const activityApi = (params) => api.get('/activity', { params })
export const activityOneApi = (id) => api.get(`/activity/${id}`)
