import { handleApiCall } from '@/lib/apiUtils'
import { listMyTeachingClassesApi, listFormClassStudentsApi, updateFormClassStudentApi } from '../api/myClasses.api'

export const listMyTeachingClassesService = (campusId) =>
  handleApiCall(() => listMyTeachingClassesApi(campusId), 'Failed to fetch your classes')

export const listFormClassStudentsService = (params) =>
  handleApiCall(() => listFormClassStudentsApi(params), 'Failed to fetch the students')

export const updateFormClassStudentService = (studentId, data) =>
  handleApiCall(() => updateFormClassStudentApi(studentId, data), 'Failed to save the details')
