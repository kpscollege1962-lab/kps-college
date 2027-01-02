import { handleApiCall } from '@/lib/apiUtils'
import { promotionPlanApi, promoteStudentsApi, moveUpApi, saveMoveRuleApi, undoPromotionApi } from '../api/promotion.api'

// validator messages read better than the generic one
const call = async (fn, fallback) => {
  const r = await handleApiCall(fn, fallback)
  const fe = r.data?.errors?.fieldErrors
  return !r.success && fe && Object.keys(fe).length ? { ...r, message: Object.values(fe).join(' • ') } : r
}

export const promotionPlanService = (campusId, params) => call(() => promotionPlanApi(campusId, params), 'Could not load the promotion')
export const promoteStudentsService = (campusId, data) => call(() => promoteStudentsApi(campusId, data), 'Could not promote the students')
export const saveMoveRuleService = (campusId, data) => call(() => saveMoveRuleApi(campusId, data), 'Could not save who moves to another campus')
export const moveUpService = (campusId, promotionId, data) => call(() => moveUpApi(campusId, promotionId, data), 'Could not change the class')
export const undoPromotionService = (campusId, data) => call(() => undoPromotionApi(campusId, data), 'Could not undo the promotion')
