import api from '@/lib/api'

export const listMyTeachingClassesApi = (campusId) =>
  api.get('/teacher/my-classes', { params: { campusId } })
// Class in-charge (form master): the class's students with full details; edit contact details.
export const listFormClassStudentsApi = (params) =>
  api.get('/teacher/form-class/students', { params })

export const updateFormClassStudentApi = (studentId, data) =>
  api.patch(`/teacher/form-class/students/${studentId}`, data)
