import api from '@/lib/api'

const BASE = (campusId) => `/campuses/${campusId}/timetable`

// tempId: a temporary timetable (step 59); none / 0 = the normal timetable.
const board = (tempId) => (tempId ? { tempId } : {})

export const getCampusTimetableApi  = (campusId, sessionId, tempId) =>
  api.get(BASE(campusId), { params: { ...(sessionId ? { sessionId } : {}), ...board(tempId) } })
export const getTimetableStaffApi   = (campusId)                           => api.get(`${BASE(campusId)}/staff`)
export const getClassTimetableApi   = (campusId, classGroupId, sectionId)  =>
  api.get(`${BASE(campusId)}/class`, { params: { classGroupId, sectionId } })

export const createPeriodApi        = (campusId, data, tempId)       => api.post(`${BASE(campusId)}/periods`, { ...data, ...board(tempId) })
export const deletePeriodApi        = (campusId, periodId)           => api.delete(`${BASE(campusId)}/periods/${periodId}`)
// sessionId: only that session's classes (the periods are shared by every session)
export const emptyPeriodApi         = (campusId, periodId, sessionId) => api.post(`${BASE(campusId)}/periods/${periodId}/empty`, { sessionId })

// A new session's timetable from the session before: what would be copied / copy it
export const copyPreviewApi         = (campusId, sessionId) => api.get(`${BASE(campusId)}/copy`, { params: { sessionId } })
export const copyTimetableApi       = (campusId, sessionId) => api.post(`${BASE(campusId)}/copy`, { sessionId })

export const upsertSlotApi          = (campusId, periodId, classGroupId, sectionId, data) =>
  api.put(`${BASE(campusId)}/periods/${periodId}/classes/${classGroupId}/sections/${sectionId}/slot`, data)
export const clearSlotApi           = (campusId, periodId, classGroupId, sectionId) =>
  api.delete(`${BASE(campusId)}/periods/${periodId}/classes/${classGroupId}/sections/${sectionId}/slot`)

export const updatePeriodBreaksApi  = (campusId, periodId, data) =>
  api.patch(`${BASE(campusId)}/periods/${periodId}/breaks`, data)

export const batchUpdateTimingsApi  = (campusId, data) =>
  api.patch(`${BASE(campusId)}/timings/batch`, data)

export const swapSlotsApi = (campusId, slotA, slotB) =>
  api.post(`${BASE(campusId)}/slots/swap`, { slotA, slotB })

// Undo / Reset: cells [{ periodId, classGroupId, sectionId, content: {label, subjectId1, subjectId2, staffId1, staffId2} | null }]
export const setSlotsApi = (campusId, cells) => api.put(`${BASE(campusId)}/slots/batch`, { cells })

// Temporary timetables
export const listTempsApi    = (campusId, sessionId) => api.get(`${BASE(campusId)}/temps`, { params: sessionId ? { sessionId } : {} })
export const tempOnApi       = (campusId, date)      => api.get(`${BASE(campusId)}/temps/on`, { params: { date } })
export const getTempApi      = (campusId, tempId)    => api.get(`${BASE(campusId)}/temps/${tempId}`)
export const createTempApi   = (campusId, data)      => api.post(`${BASE(campusId)}/temps`, data)
export const updateTempApi   = (campusId, tempId, data) => api.patch(`${BASE(campusId)}/temps/${tempId}`, data)
export const issueTempApi    = (campusId, tempId)    => api.post(`${BASE(campusId)}/temps/${tempId}/issue`)
export const withdrawTempApi = (campusId, tempId)    => api.post(`${BASE(campusId)}/temps/${tempId}/withdraw`)
export const deleteTempApi   = (campusId, tempId)    => api.delete(`${BASE(campusId)}/temps/${tempId}`)

// Header / footer's first line per print + "in force from" date
export const savePrintSettingsApi = (campusId, data) => api.put(`${BASE(campusId)}/print-settings`, data)
