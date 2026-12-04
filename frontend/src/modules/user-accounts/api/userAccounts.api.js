import api from '@/lib/api'

export const listAccountsApi = (params) => api.get('/users', { params })
// Campus Admin: the accounts of their own campus
export const listCampusAccountsApi = (campusId, params) => api.get(`/campuses/${campusId}/users`, { params })
export const setAccountActiveApi = (userId, isActive) => api.patch(`/users/${userId}/active`, { isActive })
