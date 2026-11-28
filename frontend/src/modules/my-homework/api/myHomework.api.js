import api from '@/lib/api'

// Student's own classwork and homework (/me/homework): the class comes from the signed-in student.
export const listMyHomeworkApi = (params) => api.get('/me/homework', { params })
export const myHomeworkSummaryApi = () => api.get('/me/homework/summary')
export const handInApi = (homeworkId, formData, onUploadProgress) =>
  api.post(`/me/homework/${homeworkId}/submission`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress,
  })
export const takeBackApi = (homeworkId) => api.delete(`/me/homework/${homeworkId}/submission`)
