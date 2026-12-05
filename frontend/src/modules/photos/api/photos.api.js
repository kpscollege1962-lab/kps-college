import api from '@/lib/api'

const base = (campusId) => `/campuses/${campusId}/photos`
const multipart = { headers: { 'Content-Type': 'multipart/form-data' } }

// kind = 'students' | 'staff'
export const photosApi = (campusId, params) => api.get(base(campusId), { params })
export const savePhotoApi = (campusId, kind, id, formData) => api.post(`${base(campusId)}/${kind}/${id}`, formData, multipart)
export const removePhotoApi = (campusId, kind, id) => api.delete(`${base(campusId)}/${kind}/${id}`)
