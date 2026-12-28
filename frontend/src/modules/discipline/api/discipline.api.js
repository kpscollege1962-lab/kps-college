import api from '@/lib/api'

const multipart = { headers: { 'Content-Type': 'multipart/form-data' } }
const base = (campusId) => `/campuses/${campusId}/discipline`

// rules and regulations (everyone reads; the Chief Proctor / admins write)
export const rulesApi = (campusId, params) => api.get(`${base(campusId)}/rules`, { params })
export const createRuleApi = (campusId, data) => api.post(`${base(campusId)}/rules`, data)
export const updateRuleApi = (campusId, id, data) => api.patch(`${base(campusId)}/rules/${id}`, data)
export const deleteRuleApi = (campusId, id) => api.delete(`${base(campusId)}/rules/${id}`)

// disciplinary records of one campus
export const peopleApi = (campusId, params) => api.get(`${base(campusId)}/people`, { params })
export const recordsApi = (campusId, params) => api.get(`${base(campusId)}/records`, { params })
export const createRecordApi = (campusId, formData) => api.post(`${base(campusId)}/records`, formData, multipart)
export const deleteRecordApi = (campusId, id) => api.delete(`${base(campusId)}/records/${id}`)

// a student's records at every campus (the student's profile)
export const studentRecordsApi = (studentId) => api.get(`/discipline/students/${studentId}/records`)
export const createStudentRecordApi = (studentId, formData) => api.post(`/discipline/students/${studentId}/records`, formData, multipart)
export const deleteStudentRecordApi = (studentId, id) => api.delete(`/discipline/students/${studentId}/records/${id}`)

// the signed-in student's own records
export const myRecordsApi = () => api.get('/me/discipline')

// discipline clearance (SLC)
export const clearancesApi = (campusId, params) => api.get(`${base(campusId)}/clearance`, { params })
export const clearanceStatusApi = (campusId, studentId) => api.get(`${base(campusId)}/clearance/students/${studentId}`)
export const closeClearanceApi = (campusId, studentId, data) => api.post(`${base(campusId)}/clearance/students/${studentId}/close`, data)
export const reopenClearanceApi = (campusId, id, data) => api.post(`${base(campusId)}/clearance/${id}/reopen`, data)
