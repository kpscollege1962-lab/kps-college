import api from '@/lib/api'

export const listAccountsApi = (params) => api.get('/users', { params })
// Campus Admin: the accounts of their own campus
export const listCampusAccountsApi = (campusId, params) => api.get(`/campuses/${campusId}/users`, { params })
// The account tools go to /users (Super Admin, School Admin) or, with `scope` = a campus id, to
// /campuses/:id/users (a Campus Admin: the accounts of their own campus only; the server checks).
const base = (scope) => (scope ? `/campuses/${scope}/users` : '/users')
export const setAccountActiveApi = (userId, isActive, scope) => api.patch(`${base(scope)}/${userId}/active`, { isActive })
export const roleOptionsApi   = (scope)                      => api.get(`${base(scope)}/role-options`)
export const setUsernameApi   = (userId, username, scope)    => api.patch(`${base(scope)}/${userId}/username`, { username })
export const resetPasswordApi = (userId, data, scope)        => api.post(`${base(scope)}/${userId}/password`, data)
export const addRoleApi       = (userId, data, scope)        => api.post(`${base(scope)}/${userId}/roles`, data)
export const removeRoleApi    = (userId, assignmentId, scope) => api.delete(`${base(scope)}/${userId}/roles/${assignmentId}`)
// School Admin role (no campus): Super Admin only
export const removeGlobalRoleApi = (userId, assignmentId)    => api.delete(`/users/${userId}/global-roles/${assignmentId}`)
export const createAccountApi = (data, scope)                => api.post(base(scope), data)
export const saveAccountPhotoApi   = (userId, formData, scope) => api.post(`${base(scope)}/${userId}/photo`, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
export const removeAccountPhotoApi = (userId, scope)           => api.delete(`${base(scope)}/${userId}/photo`)
