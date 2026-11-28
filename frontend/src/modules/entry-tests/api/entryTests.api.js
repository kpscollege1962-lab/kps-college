import api from '@/lib/api'

const base = (campusId) => `/campuses/${campusId}/entry-tests`
const multipart = { headers: { 'Content-Type': 'multipart/form-data' } }

export const listEntryTestsApi = (campusId) => api.get(base(campusId))
export const createEntryTestApi = (campusId, body) => api.post(base(campusId), body)
export const getEntryTestApi = (campusId, testId) => api.get(`${base(campusId)}/${testId}`)
export const updateEntryTestApi = (campusId, testId, body) => api.patch(`${base(campusId)}/${testId}`, body)
export const setEntryTestStatusApi = (campusId, testId, body) => api.post(`${base(campusId)}/${testId}/status`, body)
export const deleteEntryTestApi = (campusId, testId) => api.delete(`${base(campusId)}/${testId}`)
export const saveEntryClassPapersApi = (campusId, testId, classGroupId, papers) => api.put(`${base(campusId)}/${testId}/classes/${classGroupId}/papers`, { papers })

export const applicantsApi = (campusId, testId, params) => api.get(`${base(campusId)}/${testId}/applicants`, { params })
export const createApplicantApi = (campusId, testId, formData) => api.post(`${base(campusId)}/${testId}/applicants`, formData, multipart)
export const updateApplicantApi = (campusId, testId, applicantId, formData) => api.patch(`${base(campusId)}/${testId}/applicants/${applicantId}`, formData, multipart)
export const deleteApplicantApi = (campusId, testId, applicantId) => api.delete(`${base(campusId)}/${testId}/applicants/${applicantId}`)
export const receiveFeeApi = (campusId, testId, applicantId, body) => api.post(`${base(campusId)}/${testId}/applicants/${applicantId}/fee`, body)
export const undoFeeApi = (campusId, testId, applicantId, body) => api.post(`${base(campusId)}/${testId}/applicants/${applicantId}/fee/undo`, body)
export const entryRollNumbersApi = (campusId, testId, body) => api.post(`${base(campusId)}/${testId}/roll-numbers`, body)

export const entryMarksApi = (campusId, testId, classGroupId) => api.get(`${base(campusId)}/${testId}/marks`, { params: { classGroupId } })
export const saveEntryMarksApi = (campusId, testId, body) => api.put(`${base(campusId)}/${testId}/marks`, body)
export const meritListApi = (campusId, testId, params) => api.get(`${base(campusId)}/${testId}/merit-list`, { params })
export const decisionApi = (campusId, testId, applicantId, body) => api.post(`${base(campusId)}/${testId}/applicants/${applicantId}/decision`, body)
export const nextGrNoApi = (campusId) => api.get(`${base(campusId)}/next-gr-no`)
export const admitApi = (campusId, testId, applicantId, body) => api.post(`${base(campusId)}/${testId}/applicants/${applicantId}/admit`, body)
