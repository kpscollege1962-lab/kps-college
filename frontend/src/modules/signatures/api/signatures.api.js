import api from '@/lib/api'

// Digital signatures (step 52): my signature, signing DMCs (per class) and certificates (per issue)
export const getMySignatureApi = () => api.get('/signatures/me')
export const saveMySignatureApi = (image) => api.put('/signatures/me', { image })
export const removeMySignatureApi = () => api.delete('/signatures/me')
export const saveStampApi = (campusId, image) => api.put(`/signatures/me/stamps/${campusId}`, { image })
export const removeStampApi = (campusId) => api.delete(`/signatures/me/stamps/${campusId}`)

const base = (campusId) => `/campuses/${campusId}/signatures`
export const dmcSigningApi = (campusId, params) => api.get(`${base(campusId)}/dmc`, { params })
export const signDmcApi = (campusId, body) => api.post(`${base(campusId)}/dmc`, body)
export const issueSigningApi = (campusId, issueId) => api.get(`${base(campusId)}/certificates/${issueId}`)
export const signIssueApi = (campusId, issueId, slot) => api.post(`${base(campusId)}/certificates/${issueId}`, { slot })
export const withdrawSignatureApi = (campusId, signatureId) => api.post(`${base(campusId)}/${signatureId}/withdraw`)
