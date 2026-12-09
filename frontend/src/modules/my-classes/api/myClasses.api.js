import api from '@/lib/api'

export const listMyTeachingClassesApi = (campusId) =>
  api.get('/teacher/my-classes', { params: { campusId } })
// Class in-charge (form master): the class's students with full details; edit contact details.
export const listFormClassStudentsApi = (params) =>
  api.get('/teacher/form-class/students', { params })

export const updateFormClassStudentApi = (studentId, data) =>
  api.patch(`/teacher/form-class/students/${studentId}`, data)

// Class in-charge: passport photo of a student of their class (multipart field "photo")
export const saveFormClassPhotoApi = (studentId, campusId, formData) =>
  api.post(`/teacher/form-class/students/${studentId}/photo`, formData, {
    params: { campusId },
    headers: { 'Content-Type': 'multipart/form-data' },
  })

export const removeFormClassPhotoApi = (studentId, campusId) =>
  api.delete(`/teacher/form-class/students/${studentId}/photo`, { params: { campusId } })
