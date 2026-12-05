import { handleApiCall } from '@/lib/apiUtils'
import {
  listStudentsApi,
  getStudentApi,
  createStudentApi,
  updateStudentApi,
  saveStudentPhotoApi,
  removeStudentPhotoApi,
} from '../api/students.api'

export const listStudentsService  = (params)         =>
  handleApiCall(() => listStudentsApi(params),              'Failed to fetch students')

export const getStudentService    = (studentId)       =>
  handleApiCall(() => getStudentApi(studentId),             'Failed to fetch student')

export const createStudentService = (data)            =>
  handleApiCall(() => createStudentApi(data),               'Failed to create student')

export const updateStudentService = (studentId, data) =>
  handleApiCall(() => updateStudentApi(studentId, data),    'Failed to update student')

// passport photo (the dialog sends a JPG with the background already made white)
export const saveStudentPhotoService = (studentId, file) => {
  const fd = new FormData()
  fd.append('photo', file)
  return handleApiCall(() => saveStudentPhotoApi(studentId, fd), 'Could not save the photo')
}
export const removeStudentPhotoService = (studentId) =>
  handleApiCall(() => removeStudentPhotoApi(studentId), 'Could not remove the photo')
