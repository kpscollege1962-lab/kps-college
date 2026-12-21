import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { printDesignService } from '../services/cards.service'
import { presetFor } from '../utils/presets'

// The ready-made design of each printout kind, made once (a stable object for the pages).
const readyMade = new Map()
const readyMadeOf = (purpose) => {
  if (!readyMade.has(purpose)) readyMade.set(purpose, presetFor(purpose)?.make() ?? null)
  return readyMade.get(purpose)
}

// What a printout prints with, from GET /print-design/:purpose (Dec 2026: ready-made designs are
// the default for every printout):
//   mode 'template' = the design chosen in Cards & certificates → Printouts
//   mode 'default'  = nothing chosen: the ready-made design of that kind
//   mode 'builtin'  = the page's old built-in layout, chosen on purpose → design null
// (the fee card has no built-in layout: always a design)
export const resolvePrintDesign = (data, purpose) => {
  if (!data) return null
  if (data.design) return data.design
  if (data.mode === 'builtin' && purpose !== 'fee_card') return null
  return readyMadeOf(purpose)
}

// { design (null = the page's built-in layout), templateName, common: the campus's school /
//   letterhead details for the design's {fields}, ready }
export function usePrintDesign(campusId, purpose) {
  const q = useFeeQuery(campusId ? `print-design:${campusId}:${purpose}` : null, () => printDesignService(campusId, purpose))
  return {
    design: resolvePrintDesign(q.data, purpose),
    templateName: q.data?.templateName ?? (q.data?.mode === 'default' ? 'Ready-made design' : null),
    common: q.data?.common ?? {},
    ready: !q.loading,
  }
}
