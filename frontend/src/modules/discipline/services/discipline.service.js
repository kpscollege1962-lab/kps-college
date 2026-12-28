import { handleApiCall } from '@/lib/apiUtils'
import * as a from '../api/discipline.api'

// validator messages read better than the generic one
const withFields = async (fn, fallback) => {
  const r = await handleApiCall(fn, fallback)
  const fe = r.data?.errors?.fieldErrors
  return !r.success && fe && Object.keys(fe).length ? { ...r, message: Object.values(fe).join(' • ') } : r
}
const formOf = (data, file) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(data)) if (v !== undefined && v !== null && v !== '') fd.append(k, v)
  if (file) fd.append('file', file)
  return fd
}

export const rulesService = (campusId, params) => handleApiCall(() => a.rulesApi(campusId, params), 'Could not load the rules')
export const createRuleService = (campusId, data) => withFields(() => a.createRuleApi(campusId, data), 'Could not add the rule')
export const updateRuleService = (campusId, id, data) => withFields(() => a.updateRuleApi(campusId, id, data), 'Could not save the rule')
export const deleteRuleService = (campusId, id) => handleApiCall(() => a.deleteRuleApi(campusId, id), 'Could not delete the rule')

export const peopleService = (campusId, params) => handleApiCall(() => a.peopleApi(campusId, params), 'Could not search')
export const recordsService = (campusId, params) => handleApiCall(() => a.recordsApi(campusId, params), 'Could not load the records')
export const createRecordService = (campusId, data, file) => withFields(() => a.createRecordApi(campusId, formOf(data, file)), 'Could not add the record')
export const deleteRecordService = (campusId, id) => handleApiCall(() => a.deleteRecordApi(campusId, id), 'Could not delete the record')

export const studentRecordsService = (studentId) => handleApiCall(() => a.studentRecordsApi(studentId), 'Could not load the records')
export const createStudentRecordService = (studentId, data, file) => withFields(() => a.createStudentRecordApi(studentId, formOf(data, file)), 'Could not add the record')
export const deleteStudentRecordService = (studentId, id) => handleApiCall(() => a.deleteStudentRecordApi(studentId, id), 'Could not delete the record')

export const myRecordsService = () => handleApiCall(() => a.myRecordsApi(), 'Could not load your record')

export const clearancesService = (campusId, params) => handleApiCall(() => a.clearancesApi(campusId, params), 'Could not load the list')
export const clearanceStatusService = (campusId, studentId) => handleApiCall(() => a.clearanceStatusApi(campusId, studentId), 'Could not load the student')
export const closeClearanceService = (campusId, studentId, data) => withFields(() => a.closeClearanceApi(campusId, studentId, data), 'Could not close the account')
export const reopenClearanceService = (campusId, id, data) => withFields(() => a.reopenClearanceApi(campusId, id, data), 'Could not reopen the account')
