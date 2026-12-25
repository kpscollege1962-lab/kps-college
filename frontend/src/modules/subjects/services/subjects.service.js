import { handleApiCall } from '@/lib/apiUtils'
import {
  listSubjectsApi,
  createSubjectApi,
  updateSubjectApi,
  deleteSubjectApi,
  updateExamSubjectApi,
} from '../api/subjects.api'

export const listSubjectsService = (params) =>
  handleApiCall(() => listSubjectsApi(params), 'Failed to fetch subjects')

export const createSubjectService = (data) =>
  handleApiCall(() => createSubjectApi(data), 'Failed to create subject')

export const updateSubjectService = (subjectId, data) =>
  handleApiCall(() => updateSubjectApi(subjectId, data), 'Failed to update subject')

export const updateExamSubjectService = (subjectId, data) =>
  handleApiCall(() => updateExamSubjectApi(subjectId, data), 'Failed to save the exam subject')

export const deleteSubjectService = (subjectId) =>
  handleApiCall(() => deleteSubjectApi(subjectId), 'Failed to delete subject')

