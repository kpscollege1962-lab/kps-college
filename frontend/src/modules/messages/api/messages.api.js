import api from '@/lib/api'

const at = (campusId) => ({ params: campusId ? { campusId } : {} })

export const messageSummaryApi = (campusId) => api.get('/messages/summary', at(campusId))
export const messagesToSendApi = (campusId, kind) => api.get('/messages/to-send', { params: { ...(campusId ? { campusId } : {}), ...(kind ? { kind } : {}) } })
export const messageHistoryApi = (params) => api.get('/messages/history', { params })
export const wrongNumbersApi = (campusId) => api.get('/messages/wrong-numbers', at(campusId))
// action: sent | unsent | leave-out | send-again
export const messageActionApi = (action, campusId, ids) => api.post(`/messages/${action}`, { ids }, at(campusId))
export const messageSettingsApi = (campusId) => api.get('/messages/settings', at(campusId))
export const saveMessageSettingsApi = (campusId, data) => api.put('/messages/settings', data, at(campusId))
export const sendTestEmailApi = (campusId) => api.post('/messages/test-email', {}, at(campusId))
