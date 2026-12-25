import api from '@/lib/api'

const c = (campusId) => `/campuses/${campusId}`

// Settings (late fine, bank details on the challan) + campus name/address/phone
export const getFeeSettingsApi  = (campusId)       => api.get(`${c(campusId)}/fee-settings`)
export const saveFeeSettingsApi = (campusId, data) => api.put(`${c(campusId)}/fee-settings`, data)

// Concessions
export const listConcessionsApi  = (campusId, params)    => api.get(`${c(campusId)}/fee-concessions`, { params })
export const createConcessionApi = (campusId, data)      => api.post(`${c(campusId)}/fee-concessions`, data)
export const updateConcessionApi = (campusId, id, data)  => api.patch(`${c(campusId)}/fee-concessions/${id}`, data)
export const concessionRoomApi = (campusId, enrollmentId, params) => api.get(`${c(campusId)}/fee-concessions/room/${enrollmentId}`, { params })
export const concessionSiblingsApi = (campusId, enrollmentId, params) => api.get(`${c(campusId)}/fee-concessions/siblings/${enrollmentId}`, { params })

// Counter
export const searchFeeStudentsApi = (campusId, params)               => api.get(`${c(campusId)}/fee-collection/students`, { params })
export const studentFeeAccountApi = (campusId, enrollmentId, params) => api.get(`${c(campusId)}/fee-collection/students/${enrollmentId}`, { params })

// Challans
export const listFeeChallansApi    = (campusId, params)    => api.get(`${c(campusId)}/fee-challans`, { params })
export const getFeeChallanApi      = (campusId, id)        => api.get(`${c(campusId)}/fee-challans/${id}`)
export const generateFeeChallansApi = (campusId, data)     => api.post(`${c(campusId)}/fee-challans/generate`, data)
export const cancelFeeChallanApi   = (campusId, id)        => api.patch(`${c(campusId)}/fee-challans/${id}/cancel`)
export const waiveFeeFineApi       = (campusId, id)        => api.post(`${c(campusId)}/fee-challans/${id}/waive-fine`)
export const receivePaymentApi     = (campusId, id, data)  => api.post(`${c(campusId)}/fee-challans/${id}/payments`, data)
export const voidPaymentApi        = (campusId, id, paymentId, data) =>
  api.post(`${c(campusId)}/fee-challans/${id}/payments/${paymentId}/void`, data)

// Reports
// fee cards: { sessionId, classGroupId?, sectionId?, enrollmentId? }
export const feeCardsApi = (campusId, params) => api.get(`${c(campusId)}/fee-reports/fee-cards`, { params })
export const feeDefaultersApi   = (campusId, params) => api.get(`${c(campusId)}/fee-reports/defaulters`, { params })
export const feeCollectionApi   = (campusId, params) => api.get(`${c(campusId)}/fee-reports/collection`, { params })
export const feeMonthSummaryApi = (campusId, params) => api.get(`${c(campusId)}/fee-reports/month`, { params })

// Siblings: family challans
export const setFamilyChallansApi = (campusId, data)        => api.post(`${c(campusId)}/fee-challans/families`, data)
export const getFamilyApi          = (campusId, familyNo, params) => api.get(`${c(campusId)}/fee-challans/families/${familyNo}`, { params })
export const payFamilyApi          = (campusId, familyNo, data) => api.post(`${c(campusId)}/fee-challans/families/${familyNo}/payments`, data)
export const siblingsApi = (campusId, enrollmentId, params) => api.get(`${c(campusId)}/fee-collection/students/${enrollmentId}/siblings`, { params })
export const familyChallanApi = (campusId, enrollmentId, data) => api.post(`${c(campusId)}/fee-collection/students/${enrollmentId}/family-challan`, data)
export const leaveFamilyChallanApi = (campusId, enrollmentId, data) => api.post(`${c(campusId)}/fee-collection/students/${enrollmentId}/family-challan/separate`, data)
export const setFamilyApi = (campusId, enrollmentId, data) => api.put(`${c(campusId)}/fee-collection/students/${enrollmentId}/family`, data)

// Opening balance (old unpaid fee per student, added to the next challan as previous dues)
export const listOpeningBalancesApi = (campusId, params) => api.get(`${c(campusId)}/fee-opening-balances`, { params })
export const saveOpeningBalancesApi = (campusId, data)   => api.put(`${c(campusId)}/fee-opening-balances`, data)

// Student fees: a student's own amount for a fee head (transport by route etc.)
export const listStudentFeesApi   = (campusId, params) => api.get(`${c(campusId)}/student-fees`, { params })
export const studentFeeSummaryApi = (campusId, params) => api.get(`${c(campusId)}/student-fees/summary`, { params })
export const saveStudentFeesApi   = (campusId, data)   => api.put(`${c(campusId)}/student-fees`, data)
// one student: every fee head with the class amount and the student's own amount
export const studentOwnFeesApi     = (campusId, enrollmentId, params) => api.get(`${c(campusId)}/student-fees/student/${enrollmentId}`, { params })
export const saveStudentOwnFeesApi = (campusId, enrollmentId, data)   => api.put(`${c(campusId)}/student-fees/student/${enrollmentId}`, data)
// fee clearance: the accounts office closes a student's fee account before the SLC
export const listClearancesApi   = (campusId, params)           => api.get(`${c(campusId)}/fee-clearance`, { params })
export const leaversReportApi    = (campusId, params)           => api.get(`${c(campusId)}/fee-clearance/leavers`, { params })
export const clearanceStatusApi  = (campusId, studentId)        => api.get(`${c(campusId)}/fee-clearance/students/${studentId}`)
export const closeAccountApi     = (campusId, studentId, data)  => api.post(`${c(campusId)}/fee-clearance/students/${studentId}/close`, data)
export const reopenAccountApi    = (campusId, clearanceId, data) => api.post(`${c(campusId)}/fee-clearance/${clearanceId}/reopen`, data)
// several challans paid at once: all saved or none
export const receivePaymentsBatchApi = (campusId, data) => api.post(`${c(campusId)}/fee-challans/payments/batch`, data)
