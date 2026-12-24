import { useState } from 'react'
import { toast } from 'sonner'
import CardPrint from '@/modules/cards/components/CardPrint'
import { usePrintDesign } from '@/modules/cards/hooks/usePrintDesign'
import { feeCardData } from '@/modules/cards/utils/printoutData'
import { presetFor } from '@/modules/cards/utils/presets'
import { feeCardsService } from '../services/feeOffice.service'

// Fee cards (a row per month of the session) in the design chosen in Cards & certificates →
// Printouts; none chosen = the ready-made KPS fee card. printFeeCards(print, { sessionId,
// classGroupId?, sectionId?, enrollmentId?, enrollmentIds? }) loads the cards and prints them
// (usePrintJob's print). A list of params (ticked classes + ticked students) = one print job, a
// student picked twice prints once; any failure = nothing printed.
export function useFeeCards(campusId) {
  const tpl = usePrintDesign(campusId, 'fee_card')
  const [busy, setBusy] = useState(false)
  const printFeeCards = async (print, params) => {
    setBusy(true)
    const cards = new Map()
    for (const p of Array.isArray(params) ? params : [params]) {
      const r = await feeCardsService(campusId, p)
      if (!r.success) { setBusy(false); toast.error(r.message); return }
      for (const c of r.data.cards) if (!cards.has(c.enrollmentId)) cards.set(c.enrollmentId, c)
    }
    setBusy(false)
    if (!cards.size) { toast.info('No students to print a fee card for'); return }
    const design = tpl.design ?? presetFor('fee_card').make()
    print(<CardPrint design={design} cards={[...cards.values()].map((c) => ({ key: c.enrollmentId, data: feeCardData(tpl.common, c) }))} />)
  }
  return { printFeeCards, busy: busy || !tpl.ready }
}
