import api from '@/lib/api'

const base = (campusId) => `/campuses/${campusId}/exams`

export const listExamsApi = (campusId, params) => api.get(base(campusId), { params })
export const getExamApi = (campusId, examId) => api.get(`${base(campusId)}/${examId}`)
export const createExamApi = (campusId, body) => api.post(base(campusId), body)
export const updateExamApi = (campusId, examId, body) => api.patch(`${base(campusId)}/${examId}`, body)
export const setExamStatusApi = (campusId, examId, body) => api.post(`${base(campusId)}/${examId}/status`, body)
export const deleteExamApi = (campusId, examId) => api.delete(`${base(campusId)}/${examId}`)
export const completionApi = (campusId, examId) => api.get(`${base(campusId)}/${examId}/completion`)

export const saveClassPapersApi = (campusId, examId, classGroupId, papers, markers = []) =>
  api.put(`${base(campusId)}/${examId}/classes/${classGroupId}/papers`, { papers, markers })
export const copyPapersApi = (campusId, examId, body) => api.post(`${base(campusId)}/${examId}/copy-papers`, body)

export const candidatesApi = (campusId, examId, params) => api.get(`${base(campusId)}/${examId}/candidates`, { params })
export const rollNumbersApi = (campusId, examId, body) => api.post(`${base(campusId)}/${examId}/roll-numbers`, body)
export const setRollNumberApi = (campusId, examId, enrollmentId, rollNo) =>
  api.put(`${base(campusId)}/${examId}/candidates/${enrollmentId}/roll-number`, { rollNo })

export const myAwardListsApi = (campusId) => api.get(`${base(campusId)}/my-award-lists`)
export const awardListProgressApi = (campusId, examId) => api.get(`${base(campusId)}/${examId}/award-lists`)
export const getAwardListApi = (campusId, examId, paperId, sectionId) =>
  api.get(`${base(campusId)}/${examId}/papers/${paperId}/award-list`, { params: { sectionId } })
export const saveAwardListApi = (campusId, examId, paperId, body) =>
  api.put(`${base(campusId)}/${examId}/papers/${paperId}/award-list`, body)
// weightage of a paper: marks for attendance / class performance (step 65)
export const setPaperWeightageApi = (campusId, examId, paperId, body) =>
  api.put(`${base(campusId)}/${examId}/papers/${paperId}/weightage`, body)
export const unlockAwardListApi = (campusId, examId, paperId, body) =>
  api.post(`${base(campusId)}/${examId}/papers/${paperId}/award-list/unlock`, body)

export const resultsApi = (campusId, examId, params) => api.get(`${base(campusId)}/${examId}/results`, { params })
export const saveRemarksApi = (campusId, examId, body) => api.put(`${base(campusId)}/${examId}/remarks`, body)
export const analysisApi = (campusId, examId, params) => api.get(`${base(campusId)}/${examId}/analysis`, { params })
export const absenteesApi = (campusId, examId) => api.get(`${base(campusId)}/${examId}/absentees`)

export const paperFilesApi = (campusId, examId, params) => api.get(`${base(campusId)}/${examId}/files`, { params })
export const uploadPaperFileApi = (campusId, examId, paperId, formData) =>
  api.post(`${base(campusId)}/${examId}/papers/${paperId}/files`, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
export const updatePaperFileApi = (campusId, examId, fileId, body) => api.patch(`${base(campusId)}/${examId}/files/${fileId}`, body)
export const deletePaperFileApi = (campusId, examId, fileId) => api.delete(`${base(campusId)}/${examId}/files/${fileId}`)

export const myExamsApi = () => api.get('/me/exams')
export const myResultApi = (examId) => api.get(`/me/exams/${examId}/result`)

// Checked answer sheets (award list) and the gazette
export const uploadAnswerSheetApi = (campusId, examId, paperId, enrollmentId, formData) =>
  api.post(`${base(campusId)}/${examId}/papers/${paperId}/answer-sheets/${enrollmentId}`, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
// serial number of a question paper answered on the paper (step 74); null = taken back
export const setPaperSerialApi = (campusId, examId, paperId, enrollmentId, serialNo) =>
  api.put(`${base(campusId)}/${examId}/papers/${paperId}/answer-sheets/${enrollmentId}/serial`, { serialNo })
export const removeAnswerSheetApi = (campusId, examId, paperId, enrollmentId) =>
  api.delete(`${base(campusId)}/${examId}/papers/${paperId}/answer-sheets/${enrollmentId}`)
export const gazetteApi = (campusId, examId, params) => api.get(`${base(campusId)}/${examId}/gazette`, { params })
export const postponePaperApi = (campusId, examId, paperId, body) => api.post(`/campuses/${campusId}/exams/${examId}/papers/${paperId}/postpone`, body)
