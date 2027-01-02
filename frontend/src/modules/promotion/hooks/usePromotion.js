import { useCallback, useEffect, useState } from 'react'
import { promotionPlanService, promoteStudentsService, moveUpService, saveMoveRuleService, undoPromotionService } from '../services/promotion.service'

// The promotion plan of one campus + session (exam and percentage optional: the server picks the
// final exam and the last used percentage).
export function usePromotion(campusId, sessionId, { examId, percent } = {}) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    if (!campusId || !sessionId) return
    setLoading(true)
    setError(null)
    const r = await promotionPlanService(campusId, { sessionId, examId: examId || undefined, percent: percent ?? undefined })
    if (r.success) setData(r.data)
    else { setData(null); setError(r.message) }
    setLoading(false)
  }, [campusId, sessionId, examId, percent])

  useEffect(() => { load() }, [load]) // eslint-disable-line react-hooks/set-state-in-effect

  const promote = (body) => promoteStudentsService(campusId, body)
  const moveUp = (promotionId, body) => moveUpService(campusId, promotionId, body)
  const saveMoveRule = (body) => saveMoveRuleService(campusId, body)
  const undoPromotion = (body) => undoPromotionService(campusId, body)

  return { data, loading, error, reload: load, promote, moveUp, saveMoveRule, undoPromotion }
}
