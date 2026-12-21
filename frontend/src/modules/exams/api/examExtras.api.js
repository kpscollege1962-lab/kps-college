import api from '@/lib/api'

// Step 38: exclusions, exam fines, sitting plan + rooms, progress reports, class tests / quizzes,
// paper makers, extra answer sheets.
const exams = (campusId) => `/campuses/${campusId}/exams`
const multipart = { headers: { 'Content-Type': 'multipart/form-data' } }

export const exclusionsApi = (campusId, examId) => api.get(`${exams(campusId)}/${examId}/exclusions`)
export const addExclusionApi = (campusId, examId, body) => api.post(`${exams(campusId)}/${examId}/exclusions`, body)
export const removeExclusionApi = (campusId, examId, id) => api.delete(`${exams(campusId)}/${examId}/exclusions/${id}`)

export const examFinesApi = (campusId, examId, params) => api.get(`${exams(campusId)}/${examId}/fines`, { params })
export const addExamFinesApi = (campusId, examId, body) => api.post(`${exams(campusId)}/${examId}/fines`, body)
export const fineAbsenteesApi = (campusId, examId, body) => api.post(`${exams(campusId)}/${examId}/fines/absentees`, body)
export const collectExamFineApi = (campusId, examId, fineId, body) => api.post(`${exams(campusId)}/${examId}/fines/${fineId}/collect`, body)
export const waiveExamFineApi = (campusId, examId, fineId, body) => api.post(`${exams(campusId)}/${examId}/fines/${fineId}/waive`, body)
export const removeExamFineApi = (campusId, examId, fineId) => api.delete(`${exams(campusId)}/${examId}/fines/${fineId}`)

export const sittingPlanApi = (campusId, examId, day) => api.get(`${exams(campusId)}/${examId}/sitting-plan`, { params: day ? { day } : {} })
export const makeSittingPlanApi = (campusId, examId, body) => api.post(`${exams(campusId)}/${examId}/sitting-plan`, body)
export const clearSittingPlanApi = (campusId, examId, day) => api.delete(`${exams(campusId)}/${examId}/sitting-plan`, { params: day ? { day } : {} })
export const moveSeatApi = (campusId, examId, enrollmentId, body) => api.put(`${exams(campusId)}/${examId}/sitting-plan/seats/${enrollmentId}`, body)
export const saveExamDutiesApi = (campusId, examId, body) => api.put(`${exams(campusId)}/${examId}/duties`, body)
export const examHallApi = (campusId, examId, date) => api.get(`${exams(campusId)}/${examId}/hall`, { params: date ? { date } : {} })
export const saveExamHallApi = (campusId, examId, body) => api.put(`${exams(campusId)}/${examId}/hall`, body)
export const examRoomsApi = (campusId) => api.get(`/campuses/${campusId}/exam-rooms`)
export const addExamRoomApi = (campusId, body) => api.post(`/campuses/${campusId}/exam-rooms`, body)
export const updateExamRoomApi = (campusId, roomId, body) => api.patch(`/campuses/${campusId}/exam-rooms/${roomId}`, body)
export const removeExamRoomApi = (campusId, roomId) => api.delete(`/campuses/${campusId}/exam-rooms/${roomId}`)

export const sectionProgressApi = (campusId, params) => api.get(`${exams(campusId)}/progress`, { params })
export const studentProgressApi = (campusId, enrollmentId) => api.get(`${exams(campusId)}/progress/students/${enrollmentId}`)
export const myProgressApi = () => api.get('/me/exams/progress')

const tests = (campusId) => `/campuses/${campusId}/class-tests`
export const classTestOptionsApi = (campusId) => api.get(`${tests(campusId)}/options`)
export const classTestsApi = (campusId, params) => api.get(tests(campusId), { params })
export const createClassTestApi = (campusId, body) => api.post(tests(campusId), body)
export const updateClassTestApi = (campusId, id, body) => api.patch(`${tests(campusId)}/${id}`, body)
export const cancelClassTestApi = (campusId, id, body) => api.post(`${tests(campusId)}/${id}/cancel`, body)
export const deleteClassTestApi = (campusId, id) => api.delete(`${tests(campusId)}/${id}`)
export const classTestMarksApi = (campusId, id) => api.get(`${tests(campusId)}/${id}/marks`)
export const saveClassTestMarksApi = (campusId, id, body) => api.put(`${tests(campusId)}/${id}/marks`, body)

const content = (campusId) => `/campuses/${campusId}/exam-content`
export const paperMakingAccessApi = (campusId) => api.get(`${content(campusId)}/paper-making/access`)
export const paperMakersApi = (campusId) => api.get(`${content(campusId)}/paper-makers`)
export const addPaperMakersApi = (campusId, body) => api.post(`${content(campusId)}/paper-makers`, body)
export const removePaperMakerApi = (campusId, id) => api.delete(`${content(campusId)}/paper-makers/${id}`)

export const uploadExtraSheetApi = (campusId, examId, paperId, enrollmentId, formData) =>
  api.post(`${exams(campusId)}/${examId}/papers/${paperId}/answer-sheets/${enrollmentId}/extra`, formData, multipart)
export const removeExtraSheetApi = (campusId, examId, paperId, enrollmentId, index) =>
  api.delete(`${exams(campusId)}/${examId}/papers/${paperId}/answer-sheets/${enrollmentId}/extra/${index}`)

// Step 39: Examination → Subject papers (papers of a subject per class level, who enters the marks)
const subjectPapers = (campusId) => `/campuses/${campusId}/subject-papers`
export const subjectPapersApi = (campusId, params) => api.get(subjectPapers(campusId), { params })
export const saveSubjectPapersApi = (campusId, subjectId, level, body) => api.put(`${subjectPapers(campusId)}/${subjectId}/levels/${level}`, body)
export const savePaperTeachersApi = (campusId, body) => api.put(`${subjectPapers(campusId)}/appointments`, body)
