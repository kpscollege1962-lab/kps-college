import api from '@/lib/api'

const BASE = (campusId) => `/campuses/${campusId}/timetable/preview`
// tempId: preview a temporary timetable (step 59); none = the normal timetable
const params = (sessionId, tempId) => ({ sessionId, ...(tempId ? { tempId } : {}) })

export const getClassWisePreviewApi   = (campusId, sessionId, tempId) =>
  api.get(`${BASE(campusId)}/class`,   { params: params(sessionId, tempId) })

export const getStaffWisePreviewApi   = (campusId, sessionId, tempId) =>
  api.get(`${BASE(campusId)}/staff`,   { params: params(sessionId, tempId) })

export const getSubjectWisePreviewApi = (campusId, sessionId, tempId) =>
  api.get(`${BASE(campusId)}/subject`, { params: params(sessionId, tempId) })
