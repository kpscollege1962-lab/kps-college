import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { printSignsService } from '../services/signatures.service'

// The saved signatures a printout without a design prints (duty sheet …) when its kind of document
// is Digital (step 66): { mode, sign_exam_controller, sign_principal, sign_accountant, stamp }.
// Manual (or still loading) = empty, the lines print blank.
export function usePrintSigns(campusId, doc) {
  const q = useFeeQuery(campusId ? `print-signs:${campusId}:${doc}` : null, () => printSignsService(campusId, doc))
  return q.data ?? null
}
