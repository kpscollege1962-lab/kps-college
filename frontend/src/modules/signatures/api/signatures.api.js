import api from '@/lib/api'

// Digital signatures (steps 52–54): my signature, what waits for me, the Super Admin's signatures of
// other accounts, signing / issuing / approving DMCs (per class) and certificates (per issue)
export const getMySignatureApi = () => api.get('/signatures/me')
export const saveMySignatureApi = (image) => api.put('/signatures/me', { image })
export const removeMySignatureApi = () => api.delete('/signatures/me')
export const myWaitingApi = () => api.get('/signatures/me/waiting')

export const getUserSignatureApi = (userId) => api.get(`/signatures/users/${userId}`)
export const saveUserSignatureApi = (userId, image) => api.put(`/signatures/users/${userId}`, { image })
export const removeUserSignatureApi = (userId) => api.delete(`/signatures/users/${userId}`)

const base = (campusId) => `/campuses/${campusId}/signatures`
export const signatureOptionsApi = (campusId) => api.get(`${base(campusId)}/options`)
export const dmcSigningApi = (campusId, params) => api.get(`${base(campusId)}/dmc`, { params })
export const signDmcApi = (campusId, body) => api.post(`${base(campusId)}/dmc`, body)
export const issueDmcApi = (campusId, body) => api.post(`${base(campusId)}/dmc/issue`, body)
export const decideDmcApi = (campusId, body) => api.post(`${base(campusId)}/dmc/decide`, body)
export const withdrawDmcIssueApi = (campusId, body) => api.post(`${base(campusId)}/dmc/withdraw-issue`, body)
export const issueSigningApi = (campusId, issueId) => api.get(`${base(campusId)}/certificates/${issueId}`)
export const signIssueApi = (campusId, issueId, body) => api.post(`${base(campusId)}/certificates/${issueId}`, body)
// the campus's school stamp (Super Admin, Campus settings)
export const getStampApi = (campusId) => api.get(`${base(campusId)}/stamp`)
export const saveStampApi = (campusId, image) => api.put(`${base(campusId)}/stamp`, { image })
export const removeStampApi = (campusId) => api.delete(`${base(campusId)}/stamp`)
export const withdrawSignatureApi = (campusId, signatureId) => api.post(`${base(campusId)}/${signatureId}/withdraw`)
