import { handleApiCall } from '@/lib/apiUtils'
import {
  getClassWisePreviewApi,
  getStaffWisePreviewApi,
  getSubjectWisePreviewApi,
} from '../api/timetablePreview.api'

export const getClassWisePreviewService   = (campusId, sessionId, tempId) =>
  handleApiCall(() => getClassWisePreviewApi(campusId, sessionId, tempId),   'Failed to fetch class timetable preview')

export const getStaffWisePreviewService   = (campusId, sessionId, tempId) =>
  handleApiCall(() => getStaffWisePreviewApi(campusId, sessionId, tempId),   'Failed to fetch staff timetable preview')

export const getSubjectWisePreviewService = (campusId, sessionId, tempId) =>
  handleApiCall(() => getSubjectWisePreviewApi(campusId, sessionId, tempId), 'Failed to fetch subject timetable preview')
