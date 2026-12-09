import api from '@/lib/api'

export const listAccountsApi = (params) => api.get('/users', { params })
// Campus Admin: the accounts of their own campus
export const listCampusAccountsApi = (campusId, params) => api.get(`/campuses/${campusId}/users`, { params })
export const setAccountActiveApi = (userId, isActive) => api.patch(`/users/${userId}/active`, { isActive })

// manage User (Super Admin; School Admin except admin accounts): username, password, roles, new accounts
export const roleOptionsApi   = ()                           => api.get('/users/role-options')
export const setUsernameApi   = (userId, username)           => api.patch(`/users/${userId}/username`, { username })
export const resetPasswordApi = (userId, data)               => api.post(`/users/${userId}/password`, data)
export const addRoleApi       = (userId, data)               => api.post(`/users/${userId}/roles`, data)
export const removeRoleApi    = (userId, assignmentId)       => api.delete(`/users/${userId}/roles/${assignmentId}`)
// School Admin role (no campus): Super Admin only
export const removeGlobalRoleApi = (userId, assignmentId)    => api.delete(`/users/${userId}/global-roles/${assignmentId}`)
export const createAccountApi = (data)                       => api.post('/users', data)
export const saveAccountPhotoApi   = (userId, formData)  => api.post(`/users/${userId}/photo`, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
export const removeAccountPhotoApi = (userId)            => api.delete(`/users/${userId}/photo`)
