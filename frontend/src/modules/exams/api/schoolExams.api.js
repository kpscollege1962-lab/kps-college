import api from '@/lib/api'

// School exams: one examination for both campuses (Super Admin, School Admin).
export const listSchoolExamsApi   = (params)           => api.get('/school-exams', { params })
export const createSchoolExamApi  = (body)             => api.post('/school-exams', body)
export const updateSchoolExamApi  = (id, body)         => api.patch(`/school-exams/${id}`, body)
export const schoolExamStatusApi  = (id, body)         => api.post(`/school-exams/${id}/status`, body)
export const unlinkSchoolExamApi  = (id)               => api.delete(`/school-exams/${id}`)
export const schoolLevelsApi      = (id)               => api.get(`/school-exams/${id}/levels`)
export const saveLevelPapersApi   = (id, level, body)  => api.put(`/school-exams/${id}/levels/${level}/papers`, body)
export const schoolCandidatesApi  = (id)               => api.get(`/school-exams/${id}/candidates`)
export const schoolRollNumbersApi = (id, body)         => api.post(`/school-exams/${id}/roll-numbers`, body)
export const schoolResultsApi     = (id, level)        => api.get(`/school-exams/${id}/levels/${level}/results`)
export const schoolGazetteApi     = (id)               => api.get(`/school-exams/${id}/gazette`)
