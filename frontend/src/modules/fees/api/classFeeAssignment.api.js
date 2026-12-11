import api from '@/lib/api'

const base = (campusId) => `/campuses/${campusId}/fee-class-setup`

export const getClassFeeSetupApi = (campusId, classGroupId, params) =>
  api.get(`${base(campusId)}/${classGroupId}`, { params })

// every class of the campus: { setup, amounts: { [classGroupId]: { [feeHeadId]: amount } }, dueDays }
export const getCampusFeeSetupApi = (campusId, params) => api.get(base(campusId), { params })

export const assignClassFeesApi = (campusId, classGroupId, data) =>
  api.post(`${base(campusId)}/${classGroupId}`, data)
// Many classes at once: { classGroupIds, sessionId, dueDay?, items: [{ feeHeadId, amount }] }
export const assignFeesToClassesApi = (campusId, data) => api.post(base(campusId), data)
