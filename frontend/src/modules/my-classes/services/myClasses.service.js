import { handleApiCall } from '@/lib/apiUtils'
import {
  listMyTeachingClassesApi, listFormClassStudentsApi, updateFormClassStudentApi, saveFormClassPhotoApi, removeFormClassPhotoApi,
} from '../api/myClasses.api'

export const listMyTeachingClassesService = (campusId) =>
  handleApiCall(() => listMyTeachingClassesApi(campusId), 'Failed to fetch your classes')

export const listFormClassStudentsService = (params) =>
  handleApiCall(() => listFormClassStudentsApi(params), 'Failed to fetch the students')

export const updateFormClassStudentService = (studentId, data) =>
  handleApiCall(() => updateFormClassStudentApi(studentId, data), 'Failed to save the details')

// the photo dialog sends a JPG with the background already made white / blue
export const saveFormClassPhotoService = (studentId, campusId, file) => {
  const fd = new FormData()
  fd.append('photo', file)
  return handleApiCall(() => saveFormClassPhotoApi(studentId, campusId, fd), 'Could not save the photo')
}

export const removeFormClassPhotoService = (studentId, campusId) =>
  handleApiCall(() => removeFormClassPhotoApi(studentId, campusId), 'Could not remove the photo')
