import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { printDesignService } from '../services/cards.service'

// The design a printout uses at a campus (Cards & certificates → Printouts):
//   { design: the chosen template's design, or null = the page's built-in layout,
//     common: the campus's school / letterhead details for the design's {fields}, ready }
// purpose = 'admit_card' | 'result_card' | 'fee_card' | 'roll_slip'
export function usePrintDesign(campusId, purpose) {
  const q = useFeeQuery(campusId ? `print-design:${campusId}:${purpose}` : null, () => printDesignService(campusId, purpose))
  return {
    design: q.data?.design ?? null,
    templateName: q.data?.templateName ?? null,
    common: q.data?.common ?? {},
    ready: !q.loading,
  }
}
