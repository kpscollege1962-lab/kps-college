import api from '@/lib/api'

// Signatures (steps 52–54, 66): my signature, what waits for me (a missing signature), the Super
// Admin's signatures of other accounts, Manual / Digital per document, what prints on the lines
export const getMySignatureApi = () => api.get('/signatures/me')
export const saveMySignatureApi = (image) => api.put('/signatures/me', { image })
export const removeMySignatureApi = () => api.delete('/signatures/me')
export const myWaitingApi = () => api.get('/signatures/me/waiting')

export const getUserSignatureApi = (userId) => api.get(`/signatures/users/${userId}`)
export const saveUserSignatureApi = (userId, image) => api.put(`/signatures/users/${userId}`, { image })
export const removeUserSignatureApi = (userId) => api.delete(`/signatures/users/${userId}`)

const base = (campusId) => `/campuses/${campusId}/signatures`
// Manual / Digital signing per kind of document (step 66), Campus settings → Signatures
export const signingModesApi = (campusId) => api.get(`${base(campusId)}/modes`)
export const saveSigningModesApi = (campusId, modes) => api.put(`${base(campusId)}/modes`, { modes })
// the saved signatures an exam office / fee paper prints (Digital), any signed-in user
export const printSignsApi = (campusId, params) => api.get(`${base(campusId)}/print`, { params })
export const dmcSigningApi = (campusId, params) => api.get(`${base(campusId)}/dmc`, { params })
export const issueSigningApi = (campusId, issueId) => api.get(`${base(campusId)}/certificates/${issueId}`)
// the campus's school stamp (Super Admin, Campus settings)
export const getStampApi = (campusId) => api.get(`${base(campusId)}/stamp`)
export const saveStampApi = (campusId, image) => api.put(`${base(campusId)}/stamp`, { image })
export const removeStampApi = (campusId) => api.delete(`${base(campusId)}/stamp`)
