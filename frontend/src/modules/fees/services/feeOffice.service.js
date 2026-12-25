import { handleApiCall } from '@/lib/apiUtils'
import * as a from '../api/feeOffice.api'

// Field errors from the validators read better than the generic message.
const call = async (fn, fallback) => {
  const result = await handleApiCall(fn, fallback)
  const fieldErrors = result.data?.errors?.fieldErrors
  if (!result.success && fieldErrors && Object.keys(fieldErrors).length) {
    return { ...result, message: Object.values(fieldErrors).join(' • ') }
  }
  return result
}

export const getFeeSettingsService   = (campusId)       => call(() => a.getFeeSettingsApi(campusId), 'Failed to load fee settings')
export const saveFeeSettingsService  = (campusId, data) => call(() => a.saveFeeSettingsApi(campusId, data), 'Failed to save fee settings')

export const listConcessionsService  = (campusId, params)   => call(() => a.listConcessionsApi(campusId, params), 'Failed to load concessions')
export const createConcessionService = (campusId, data)     => call(() => a.createConcessionApi(campusId, data), 'Failed to save the concession')
export const updateConcessionService = (campusId, id, data) => call(() => a.updateConcessionApi(campusId, id, data), 'Failed to update the concession')
export const concessionRoomService = (campusId, enrollmentId, params) => call(() => a.concessionRoomApi(campusId, enrollmentId, params), 'Could not load this month\'s fee')
export const concessionSiblingsService = (campusId, enrollmentId, params) => call(() => a.concessionSiblingsApi(campusId, enrollmentId, params), 'Failed to check the brothers / sisters')

export const searchFeeStudentsService = (campusId, params)               => call(() => a.searchFeeStudentsApi(campusId, params), 'Failed to search students')
export const studentFeeAccountService = (campusId, enrollmentId, params) => call(() => a.studentFeeAccountApi(campusId, enrollmentId, params), 'Failed to load the fee account')

export const listFeeChallansService     = (campusId, params) => call(() => a.listFeeChallansApi(campusId, params), 'Failed to load challans')
export const getFeeChallanService       = (campusId, id)     => call(() => a.getFeeChallanApi(campusId, id), 'Failed to load the challan')
export const generateFeeChallansService = (campusId, data)   => call(() => a.generateFeeChallansApi(campusId, data), 'Failed to generate challans')
export const cancelFeeChallanService    = (campusId, id)     => call(() => a.cancelFeeChallanApi(campusId, id), 'Failed to cancel the challan')
export const waiveFeeFineService        = (campusId, id)     => call(() => a.waiveFeeFineApi(campusId, id), 'Failed to waive the fine')
export const receivePaymentService      = (campusId, id, data) => call(() => a.receivePaymentApi(campusId, id, data), 'Failed to save the payment')
export const voidPaymentService         = (campusId, id, paymentId, data) => call(() => a.voidPaymentApi(campusId, id, paymentId, data), 'Failed to void the payment')

export const feeCardsService = (campusId, params) => call(() => a.feeCardsApi(campusId, params), 'Failed to load the fee cards')
export const feeDefaultersService   = (campusId, params) => call(() => a.feeDefaultersApi(campusId, params), 'Failed to load defaulters')
export const feeCollectionService   = (campusId, params) => call(() => a.feeCollectionApi(campusId, params), 'Failed to load the collection report')
export const feeMonthSummaryService = (campusId, params) => call(() => a.feeMonthSummaryApi(campusId, params), 'Failed to load the month summary')

// Siblings: family challans
export const setFamilyChallansService = (campusId, data) => call(() => a.setFamilyChallansApi(campusId, data), 'Could not change the family challans')
export const getFamilyService = (campusId, familyNo, params) => call(() => a.getFamilyApi(campusId, familyNo, params), 'Could not load the family challan')
export const payFamilyService = (campusId, familyNo, data) => call(() => a.payFamilyApi(campusId, familyNo, data), 'Could not receive the family payment')
export const siblingsService = (campusId, enrollmentId, params) => call(() => a.siblingsApi(campusId, enrollmentId, params), 'Could not load the brothers / sisters')
export const familyChallanService = (campusId, enrollmentId, data) => call(() => a.familyChallanApi(campusId, enrollmentId, data), 'Could not make the family challan')
export const leaveFamilyChallanService = (campusId, enrollmentId, data) => call(() => a.leaveFamilyChallanApi(campusId, enrollmentId, data), 'Could not take it off the family challan')
export const setFamilyService = (campusId, enrollmentId, data) => call(() => a.setFamilyApi(campusId, enrollmentId, data), 'Could not change the family')

export const listOpeningBalancesService = (campusId, params) => call(() => a.listOpeningBalancesApi(campusId, params), 'Failed to load opening balances')
export const saveOpeningBalancesService = (campusId, data)   => call(() => a.saveOpeningBalancesApi(campusId, data), 'Failed to save opening balances')

export const listStudentFeesService   = (campusId, params) => call(() => a.listStudentFeesApi(campusId, params), 'Failed to load student fees')
export const studentFeeSummaryService = (campusId, params) => call(() => a.studentFeeSummaryApi(campusId, params), 'Failed to load student fees')
export const saveStudentFeesService   = (campusId, data)   => call(() => a.saveStudentFeesApi(campusId, data), 'Failed to save student fees')
export const studentOwnFeesService     = (campusId, enrollmentId, params) => call(() => a.studentOwnFeesApi(campusId, enrollmentId, params), 'Failed to load the student\'s fees')
export const saveStudentOwnFeesService = (campusId, enrollmentId, data)   => call(() => a.saveStudentOwnFeesApi(campusId, enrollmentId, data), 'Failed to save the student\'s fees')
export const listClearancesService  = (campusId, params)            => call(() => a.listClearancesApi(campusId, params), 'Failed to load fee clearances')
export const leaversReportService   = (campusId, params)            => call(() => a.leaversReportApi(campusId, params), 'Failed to load the students who left')
export const clearanceStatusService = (campusId, studentId)         => call(() => a.clearanceStatusApi(campusId, studentId), 'Failed to load the fee clearance')
export const closeAccountService    = (campusId, studentId, data)   => call(() => a.closeAccountApi(campusId, studentId, data), 'Failed to close the fee account')
export const reopenAccountService   = (campusId, clearanceId, data) => call(() => a.reopenAccountApi(campusId, clearanceId, data), 'Failed to reopen the fee account')
export const receivePaymentsBatchService = (campusId, data) => call(() => a.receivePaymentsBatchApi(campusId, data), 'Failed to receive the payments')
