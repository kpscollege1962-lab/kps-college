import api from '@/lib/api'

const base = (campusId) => `/campuses/${campusId}/exam-content`
const multipart = { headers: { 'Content-Type': 'multipart/form-data' } }

export const contentSubjectsApi = (campusId) => api.get(`${base(campusId)}/subjects`)
export const chaptersApi = (campusId, params) => api.get(`${base(campusId)}/chapters`, { params })
export const addChaptersApi = (campusId, body) => api.post(`${base(campusId)}/chapters`, body)
export const updateChapterApi = (campusId, chapterId, body) => api.patch(`${base(campusId)}/chapters/${chapterId}`, body)
export const deleteChapterApi = (campusId, chapterId) => api.delete(`${base(campusId)}/chapters/${chapterId}`)

export const syllabiApi = (campusId, examId) => api.get(`${base(campusId)}/exams/${examId}/syllabi`)
export const saveSyllabusApi = (campusId, examId, paperId, body) => api.put(`${base(campusId)}/exams/${examId}/papers/${paperId}/syllabus`, body)
export const reviewSyllabusApi = (campusId, examId, paperId, body) => api.post(`${base(campusId)}/exams/${examId}/papers/${paperId}/syllabus/review`, body)

export const questionsApi = (campusId, params) => api.get(`${base(campusId)}/questions`, { params })
export const createQuestionApi = (campusId, formData) => api.post(`${base(campusId)}/questions`, formData, multipart)
export const updateQuestionApi = (campusId, questionId, formData) => api.patch(`${base(campusId)}/questions/${questionId}`, formData, multipart)
export const deleteQuestionApi = (campusId, questionId) => api.delete(`${base(campusId)}/questions/${questionId}`)

export const questionPapersApi = (campusId, examId) => api.get(`${base(campusId)}/exams/${examId}/question-papers`)
export const createQuestionPaperApi = (campusId, examId, paperId, body) => api.post(`${base(campusId)}/exams/${examId}/papers/${paperId}/question-papers`, body)
export const getQuestionPaperApi = (campusId, qpId) => api.get(`${base(campusId)}/question-papers/${qpId}`)
export const saveQuestionPaperApi = (campusId, qpId, body) => api.put(`${base(campusId)}/question-papers/${qpId}`, body)
export const submitQuestionPaperApi = (campusId, qpId) => api.post(`${base(campusId)}/question-papers/${qpId}/submit`)
export const reviewQuestionPaperApi = (campusId, qpId, body) => api.post(`${base(campusId)}/question-papers/${qpId}/review`, body)
export const deleteQuestionPaperApi = (campusId, qpId) => api.delete(`${base(campusId)}/question-papers/${qpId}`)
export const suggestQuestionsApi = (campusId, qpId, body) => api.post(`${base(campusId)}/question-papers/${qpId}/suggest`, body)

// answered on the question paper (step 74): which papers, and the printed copies with serial numbers
export const answerOnPaperApi = (campusId, examId, items) => api.put(`${base(campusId)}/exams/${examId}/answer-on-paper`, { items })
export const paperCopiesApi = (campusId, qpId) => api.get(`${base(campusId)}/question-papers/${qpId}/copies`)
export const makePaperCopiesApi = (campusId, qpId, body) => api.post(`${base(campusId)}/question-papers/${qpId}/copies`, body)
export const reprintPaperCopiesApi = (campusId, qpId, body) => api.patch(`${base(campusId)}/question-papers/${qpId}/copies`, body)
export const deletePaperCopiesApi = (campusId, qpId) => api.delete(`${base(campusId)}/question-papers/${qpId}/copies`)
