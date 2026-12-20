import api from '@/lib/api'

// the signed-in person
export const myNoticesApi = () => api.get('/me/notices')
export const myRequestsApi = () => api.get('/me/requests')
export const createMyRequestApi = (formData) => api.post('/me/requests', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
export const cancelMyRequestApi = (id) => api.post(`/me/requests/${id}/cancel`)

// office (one campus)
export const noticesApi = (campusId) => api.get(`/campuses/${campusId}/notices`)
export const createNoticeApi = (campusId, data) => api.post(`/campuses/${campusId}/notices`, data)
export const updateNoticeApi = (campusId, id, data) => api.patch(`/campuses/${campusId}/notices/${id}`, data)
export const deleteNoticeApi = (campusId, id) => api.delete(`/campuses/${campusId}/notices/${id}`)
export const studentRequestsApi = (campusId, params) => api.get(`/campuses/${campusId}/student-requests`, { params })
export const answerRequestApi = (campusId, id, data) => api.patch(`/campuses/${campusId}/student-requests/${id}`, data)

// my own to-do list
export const todosApi = () => api.get('/me/todos')
export const createTodoApi = (data) => api.post('/me/todos', data)
export const updateTodoApi = (id, data) => api.patch(`/me/todos/${id}`, data)
export const deleteTodoApi = (id) => api.delete(`/me/todos/${id}`)

// one place to announce (portal part and / or website part); key = n<id> | w<id>
export const announcementsApi = (campusId) => api.get(`/campuses/${campusId}/announcements`)
export const createAnnouncementApi = (campusId, data) => api.post(`/campuses/${campusId}/announcements`, data)
export const updateAnnouncementApi = (campusId, key, data) => api.patch(`/campuses/${campusId}/announcements/${key}`, data)
export const deleteAnnouncementApi = (campusId, key) => api.delete(`/campuses/${campusId}/announcements/${key}`)
