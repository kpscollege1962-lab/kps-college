import { handleApiCall } from '@/lib/apiUtils'
import * as a from '../api/requests.api'

// validator messages read better than the generic one
const withFields = async (fn, fallback) => {
  const r = await handleApiCall(fn, fallback)
  const fe = r.data?.errors?.fieldErrors
  return !r.success && fe && Object.keys(fe).length ? { ...r, message: Object.values(fe).join(' • ') } : r
}

export const myNoticesService = () => handleApiCall(() => a.myNoticesApi(), 'Could not load the notices')
export const myRequestsService = () => handleApiCall(() => a.myRequestsApi(), 'Could not load your requests')
export const createMyRequestService = (data, file) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(data)) if (v !== undefined && v !== null && v !== '') fd.append(k, v)
  if (file) fd.append('attachment', file)
  return withFields(() => a.createMyRequestApi(fd), 'Could not send the request')
}
export const cancelMyRequestService = (id) => handleApiCall(() => a.cancelMyRequestApi(id), 'Could not cancel the request')

export const noticesService = (campusId) => handleApiCall(() => a.noticesApi(campusId), 'Could not load the notices')
export const createNoticeService = (campusId, data) => withFields(() => a.createNoticeApi(campusId, data), 'Could not post the notice')
export const updateNoticeService = (campusId, id, data) => withFields(() => a.updateNoticeApi(campusId, id, data), 'Could not save the notice')
export const deleteNoticeService = (campusId, id) => handleApiCall(() => a.deleteNoticeApi(campusId, id), 'Could not remove the notice')
export const studentRequestsService = (campusId, params) => handleApiCall(() => a.studentRequestsApi(campusId, params), 'Could not load the requests')
export const answerRequestService = (campusId, id, data) => withFields(() => a.answerRequestApi(campusId, id, data), 'Could not save the answer')

export const todosService = () => handleApiCall(() => a.todosApi(), 'Could not load your tasks')
export const createTodoService = (data) => withFields(() => a.createTodoApi(data), 'Could not add the task')
export const updateTodoService = (id, data) => withFields(() => a.updateTodoApi(id, data), 'Could not save the task')
export const deleteTodoService = (id) => handleApiCall(() => a.deleteTodoApi(id), 'Could not remove the task')

export const announcementsService = (campusId) => handleApiCall(() => a.announcementsApi(campusId), 'Could not load the announcements')
export const createAnnouncementService = (campusId, data) => withFields(() => a.createAnnouncementApi(campusId, data), 'Could not post the announcement')
export const updateAnnouncementService = (campusId, key, data) => withFields(() => a.updateAnnouncementApi(campusId, key, data), 'Could not save the announcement')
export const deleteAnnouncementService = (campusId, key) => handleApiCall(() => a.deleteAnnouncementApi(campusId, key), 'Could not remove the announcement')
