import api from '@/lib/api'

export const listStudentsApi  = (params)          => api.get('/students', { params })
export const getStudentApi    = (studentId)        => api.get(`/students/${studentId}`)
export const createStudentApi = (data)             => api.post('/students', data)
export const updateStudentApi = (studentId, data)  => api.patch(`/students/${studentId}`, data)

const multipart = { headers: { 'Content-Type': 'multipart/form-data' } }
export const saveStudentPhotoApi   = (studentId, formData) => api.post(`/students/${studentId}/photo`, formData, multipart)
export const removeStudentPhotoApi = (studentId)           => api.delete(`/students/${studentId}/photo`)
