import { handleApiCall } from '@/lib/apiUtils'
import * as a from '../api/schoolExams.api'

export const listSchoolExamsService   = (params)          => handleApiCall(() => a.listSchoolExamsApi(params), 'Could not load the school exams')
export const createSchoolExamService  = (body)            => handleApiCall(() => a.createSchoolExamApi(body), 'Could not create the school exam')
export const updateSchoolExamService  = (id, body)        => handleApiCall(() => a.updateSchoolExamApi(id, body), 'Could not save the school exam')
export const schoolExamStatusService  = (id, body)        => handleApiCall(() => a.schoolExamStatusApi(id, body), 'Could not change the status')
export const unlinkSchoolExamService  = (id)              => handleApiCall(() => a.unlinkSchoolExamApi(id), 'Could not separate the campuses')
export const schoolLevelsService      = (id)              => handleApiCall(() => a.schoolLevelsApi(id), 'Could not load the classes')
export const saveLevelPapersService   = (id, level, body) => handleApiCall(() => a.saveLevelPapersApi(id, level, body), 'Could not save the date sheet')
export const schoolCandidatesService  = (id)              => handleApiCall(() => a.schoolCandidatesApi(id), 'Could not load the students')
export const schoolRollNumbersService = (id, body)        => handleApiCall(() => a.schoolRollNumbersApi(id, body), 'Could not give roll numbers')
export const schoolResultsService     = (id, level)       => handleApiCall(() => a.schoolResultsApi(id, level), 'Could not load the results')
export const schoolGazetteService     = (id)              => handleApiCall(() => a.schoolGazetteApi(id), 'Could not load the gazette')
