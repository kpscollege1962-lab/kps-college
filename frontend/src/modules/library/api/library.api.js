import api from '@/lib/api'
import { handleApiCall } from '@/lib/apiUtils'

const c = (campusId) => `/campuses/${campusId}/library`
// validator messages read better than the generic one
const call = async (fn, fallback) => {
  const r = await handleApiCall(fn, fallback)
  const fe = r.data?.errors?.fieldErrors
  return !r.success && fe && Object.keys(fe).length ? { ...r, message: Object.values(fe).join(' • ') } : r
}

export const librarySettingsService = (campusId) => call(() => api.get(`${c(campusId)}/settings`), 'Could not load the library rules')
export const saveLibrarySettingsService = (campusId, data) => call(() => api.put(`${c(campusId)}/settings`, data), 'Could not save the rules')
export const booksService = (campusId, params) => call(() => api.get(`${c(campusId)}/books`, { params }), 'Could not load the books')
export const bookService = (campusId, id) => call(() => api.get(`${c(campusId)}/books/${id}`), 'Could not load the book')
export const createBookService = (campusId, data) => call(() => api.post(`${c(campusId)}/books`, data), 'Could not add the book')
export const updateBookService = (campusId, id, data) => call(() => api.patch(`${c(campusId)}/books/${id}`, data), 'Could not save the book')
export const addCopiesService = (campusId, id, data) => call(() => api.post(`${c(campusId)}/books/${id}/copies`, data), 'Could not add the copies')
export const updateCopyService = (campusId, id, data) => call(() => api.patch(`${c(campusId)}/copies/${id}`, data), 'Could not save the copy')
export const nextAccessionService = (campusId) => call(() => api.get(`${c(campusId)}/next-accession`), 'Could not load the next number')
export const borrowersService = (campusId, q) => call(() => api.get(`${c(campusId)}/borrowers`, { params: { q } }), 'Could not search')
export const borrowerService = (campusId, type, id) => call(() => api.get(`${c(campusId)}/borrowers/${type}/${id}`), 'Could not load the borrower')
export const loansService = (campusId, params) => call(() => api.get(`${c(campusId)}/loans`, { params }), 'Could not load the loans')
export const issueBookService = (campusId, data) => call(() => api.post(`${c(campusId)}/loans`, data), 'Could not issue the book')
export const returnBookService = (campusId, id, data) => call(() => api.post(`${c(campusId)}/loans/${id}/return`, data), 'Could not take the book back')
export const renewLoanService = (campusId, id) => call(() => api.post(`${c(campusId)}/loans/${id}/renew`), 'Could not renew')
export const finesService = (campusId, params) => call(() => api.get(`${c(campusId)}/fines`, { params }), 'Could not load the fines')
export const collectFineService = (campusId, id, data) => call(() => api.post(`${c(campusId)}/loans/${id}/collect-fine`, data), 'Could not collect the fine')
export const waiveFineService = (campusId, id, reason) => call(() => api.post(`${c(campusId)}/loans/${id}/waive-fine`, { reason }), 'Could not waive the fine')
export const librarySummaryService = (campusId, params) => call(() => api.get(`${c(campusId)}/summary`, { params }), 'Could not load the summary')
export const myLibraryService = () => call(() => api.get('/me/library'), 'Could not load your library books')
