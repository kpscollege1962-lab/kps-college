import { handleApiCall } from '@/lib/apiUtils'
import {
  getMySectionsApi,
  getOrCreateSessionApi,
  saveRecordsApi,
  submitSessionApi,
  reopenSessionApi,
  updateRemarksApi,
  getRegisterApi,
  saveRegisterApi,
  getMonthlyApi,
} from '../api/attendance.api'

export const getMonthlyService = (campusId, params) =>
  handleApiCall(() => getMonthlyApi(campusId, params), 'Failed to load the monthly record')

export const getMySectionsService = (campusId, sessionId, date) =>
  handleApiCall(() => getMySectionsApi(campusId, sessionId, date), 'Failed to fetch sections')

export const getOrCreateSessionService = (campusId, data) =>
  handleApiCall(() => getOrCreateSessionApi(campusId, data), 'Failed to open attendance register')

export const saveRecordsService = (campusId, sessionId, data) =>
  handleApiCall(() => saveRecordsApi(campusId, sessionId, data), 'Failed to save attendance records')

export const submitSessionService = (campusId, sessionId) =>
  handleApiCall(() => submitSessionApi(campusId, sessionId), 'Failed to submit register')

export const reopenSessionService = (campusId, sessionId) =>
  handleApiCall(() => reopenSessionApi(campusId, sessionId), 'Failed to reopen register')

export const updateRemarksService = (campusId, recordId, data) =>
  handleApiCall(() => updateRemarksApi(campusId, recordId, data), 'Failed to update remarks')

export const getRegisterService = (campusId, params) =>
  handleApiCall(() => getRegisterApi(campusId, params), 'Failed to load attendance')

export const saveRegisterService = (campusId, data) =>
  handleApiCall(() => saveRegisterApi(campusId, data), 'Failed to save attendance')
