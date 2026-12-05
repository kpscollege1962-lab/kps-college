import api from '@/lib/api'

const base = (campusId) => `/campuses/${campusId}/lecture`
const multipart = { headers: { 'Content-Type': 'multipart/form-data' } }

export const optionsApi = (campusId) => api.get(`${base(campusId)}/options`)
export const coverageApi = (campusId) => api.get(`${base(campusId)}/coverage`)

export const materialsApi = (campusId, params) => api.get(`${base(campusId)}/materials`, { params })
export const materialApi = (campusId, id) => api.get(`${base(campusId)}/materials/${id}`)
export const createMaterialApi = (campusId, formData, onUploadProgress) => api.post(`${base(campusId)}/materials`, formData, { ...multipart, onUploadProgress, timeout: 0 })
export const updateMaterialApi = (campusId, id, formData, onUploadProgress) => api.patch(`${base(campusId)}/materials/${id}`, formData, { ...multipart, onUploadProgress, timeout: 0 })
export const saveChaptersApi = (campusId, id, body) => api.put(`${base(campusId)}/materials/${id}/chapters`, body)
export const deleteMaterialApi = (campusId, id) => api.delete(`${base(campusId)}/materials/${id}`)
export const deletedMaterialsApi = (campusId) => api.get(`${base(campusId)}/materials/deleted`)
export const restoreMaterialApi = (campusId, id) => api.post(`${base(campusId)}/materials/${id}/restore`)
export const purgeMaterialApi = (campusId, id) => api.delete(`${base(campusId)}/materials/${id}/permanent`)

export const boardsApi = (campusId) => api.get(`${base(campusId)}/boards`)
export const openBoardApi = (campusId, body) => api.post(`${base(campusId)}/boards`, body)
export const boardApi = (campusId, id) => api.get(`${base(campusId)}/boards/${id}`)
export const updateBoardApi = (campusId, id, body) => api.patch(`${base(campusId)}/boards/${id}`, body)
export const savePageApi = (campusId, id, pageNo, strokes) => api.put(`${base(campusId)}/boards/${id}/pages/${pageNo}`, { strokes })
export const deletePageApi = (campusId, id, pageNo) => api.delete(`${base(campusId)}/boards/${id}/pages/${pageNo}`)
export const deleteBoardApi = (campusId, id) => api.delete(`${base(campusId)}/boards/${id}`)

export const logsApi = (campusId, params) => api.get(`${base(campusId)}/logs`, { params })
export const createLogApi = (campusId, body) => api.post(`${base(campusId)}/logs`, body)
export const updateLogApi = (campusId, id, body) => api.patch(`${base(campusId)}/logs/${id}`, body)
export const deleteLogApi = (campusId, id) => api.delete(`${base(campusId)}/logs/${id}`)

export const myMaterialsApi = (params) => api.get('/me/course-content', { params })
export const myMaterialApi = (id) => api.get(`/me/course-content/${id}`)

// Lecture → Syllabus (yearly plan per class + subject)
export const syllabusListApi = (campusId, params) => api.get(`${base(campusId)}/syllabus`, { params })
export const syllabusApi = (campusId, cg, subj) => api.get(`${base(campusId)}/syllabus/${cg}/${subj}`)
export const syllabusClassApi = (campusId, cg) => api.get(`${base(campusId)}/syllabus/class/${cg}`)
export const saveSyllabusApi = (campusId, cg, subj, body) => api.put(`${base(campusId)}/syllabus/${cg}/${subj}`, body)
export const approveSyllabusApi = (campusId, planId) => api.post(`${base(campusId)}/syllabus/plans/${planId}/approve`)
export const sendBackSyllabusApi = (campusId, planId, note) => api.post(`${base(campusId)}/syllabus/plans/${planId}/send-back`, { note })
export const syllabusDoneApi = (campusId, itemId, body) => api.patch(`${base(campusId)}/syllabus/items/${itemId}/done`, body)
export const mySyllabusApi = () => api.get('/me/syllabus')
