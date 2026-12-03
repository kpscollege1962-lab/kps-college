import api from '@/lib/api'

export const listAccountsApi = (params) => api.get('/users', { params })
export const setAccountActiveApi = (userId, isActive) => api.patch(`/users/${userId}/active`, { isActive })
