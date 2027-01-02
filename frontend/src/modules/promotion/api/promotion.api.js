import api from '@/lib/api'

const base = (campusId) => `/campuses/${campusId}/promotion`

export const promotionPlanApi = (campusId, params) => api.get(base(campusId), { params })
export const promoteStudentsApi = (campusId, data) => api.post(base(campusId), data)
export const undoPromotionApi = (campusId, data) => api.post(`${base(campusId)}/undo`, data)
export const saveMoveRuleApi = (campusId, data) => api.put(`${base(campusId)}/move-rule`, data)
export const moveUpApi = (campusId, promotionId, data) => api.patch(`${base(campusId)}/${promotionId}`, data)
