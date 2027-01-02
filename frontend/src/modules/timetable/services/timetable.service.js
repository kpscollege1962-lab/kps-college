import { handleApiCall } from '@/lib/apiUtils'
import {
  getCampusTimetableApi,
  getClassTimetableApi,
  createPeriodApi,
  deletePeriodApi,
  upsertSlotApi,
  clearSlotApi,
  getTimetableStaffApi,
  updatePeriodBreaksApi,
  batchUpdateTimingsApi,
  swapSlotsApi,
  emptyPeriodApi, setSlotsApi, copyPreviewApi, copyTimetableApi,
  listTempsApi, tempOnApi, getTempApi, createTempApi, updateTempApi, issueTempApi, withdrawTempApi, deleteTempApi,
  savePrintSettingsApi,
} from '../api/timetable.api'

export const getCampusTimetableService = (campusId, sessionId, tempId) =>
  handleApiCall(() => getCampusTimetableApi(campusId, sessionId, tempId), 'Failed to fetch timetable')

export const getClassTimetableService = (campusId, classGroupId, sectionId) =>
  handleApiCall(() => getClassTimetableApi(campusId, classGroupId, sectionId), 'Failed to fetch class timetable')

export const createPeriodService = (campusId, data, tempId) =>
  handleApiCall(() => createPeriodApi(campusId, data, tempId), 'Failed to create period')

export const emptyPeriodService = (campusId, periodId, sessionId) =>
  handleApiCall(() => emptyPeriodApi(campusId, periodId, sessionId), 'Failed to empty the period')

export const copyPreviewService = (campusId, sessionId) =>
  handleApiCall(() => copyPreviewApi(campusId, sessionId), 'Failed to look for an earlier timetable')
export const copyTimetableService = (campusId, sessionId) =>
  handleApiCall(() => copyTimetableApi(campusId, sessionId), 'Failed to copy the timetable')

export const setSlotsService = (campusId, cells) =>
  handleApiCall(() => setSlotsApi(campusId, cells), 'Failed to change the timetable')

export const listTempsService = (campusId, sessionId) =>
  handleApiCall(() => listTempsApi(campusId, sessionId), 'Failed to load the temporary timetables')
export const tempOnService = (campusId, date) =>
  handleApiCall(() => tempOnApi(campusId, date), 'Failed to load the temporary timetable')
export const getTempService = (campusId, tempId) =>
  handleApiCall(() => getTempApi(campusId, tempId), 'Failed to load the temporary timetable')
export const createTempService = (campusId, data) =>
  handleApiCall(() => createTempApi(campusId, data), 'Failed to make the temporary timetable')
export const updateTempService = (campusId, tempId, data) =>
  handleApiCall(() => updateTempApi(campusId, tempId, data), 'Failed to save the temporary timetable')
export const issueTempService = (campusId, tempId) =>
  handleApiCall(() => issueTempApi(campusId, tempId), 'Failed to issue the temporary timetable')
export const withdrawTempService = (campusId, tempId) =>
  handleApiCall(() => withdrawTempApi(campusId, tempId), 'Failed to withdraw the temporary timetable')
export const deleteTempService = (campusId, tempId) =>
  handleApiCall(() => deleteTempApi(campusId, tempId), 'Failed to delete the temporary timetable')

export const savePrintSettingsService = (campusId, data) =>
  handleApiCall(() => savePrintSettingsApi(campusId, data), 'Failed to save the print settings')

export const deletePeriodService = (campusId, periodId) =>
  handleApiCall(() => deletePeriodApi(campusId, periodId), 'Failed to delete period')

export const upsertSlotService = (campusId, periodId, classGroupId, sectionId, data) =>
  handleApiCall(() => upsertSlotApi(campusId, periodId, classGroupId, sectionId, data), 'Failed to update slot')

export const clearSlotService = (campusId, periodId, classGroupId, sectionId) =>
  handleApiCall(() => clearSlotApi(campusId, periodId, classGroupId, sectionId), 'Failed to clear slot')

export const getTimetableStaffService = (campusId) =>
  handleApiCall(() => getTimetableStaffApi(campusId), 'Failed to fetch staff')

export const updatePeriodBreaksService = (campusId, periodId, data) =>
  handleApiCall(() => updatePeriodBreaksApi(campusId, periodId, data), 'Failed to update breaks')

export const batchUpdateTimingsService = (campusId, data) =>
  handleApiCall(() => batchUpdateTimingsApi(campusId, data), 'Failed to update timings')

export const swapSlotsService = (campusId, slotA, slotB) =>
  handleApiCall(() => swapSlotsApi(campusId, slotA, slotB), 'Failed to swap slots')
