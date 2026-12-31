import { useState } from 'react'
import { toast } from 'sonner'
import CardPrint from '@/modules/cards/components/CardPrint'
import { usePrintDesign } from '@/modules/cards/hooks/usePrintDesign'
import { challanData, challanWithFeeCard, designHasChallan, feeCardData, noChallanData } from '@/modules/cards/utils/printoutData'
import { presetFor } from '@/modules/cards/utils/presets'
import { feeCardsService, getFeeSettingsService, listFeeChallansService } from '../services/feeOffice.service'

// the challan the card shows, the same one "Print challan" prints: the newest open challan (main fee
// first), else the newest paid one (prints "Paid"); carried / cancelled ones never
const pickChallan = (list) => {
  const newest = (a, b) => (b.year * 12 + b.month) - (a.year * 12 + a.month) || b.id - a.id
  const open = list.filter((c) => c.status === 'unpaid' || c.status === 'partial').sort(newest)
  const paid = list.filter((c) => c.status === 'paid').sort(newest)
  return open.find((c) => !c.group) ?? open[0] ?? paid.find((c) => !c.group) ?? paid[0] ?? null
}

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
    if (!cards.size) { setBusy(false); toast.info('No students to print a fee card for'); return }
    const design = tpl.design ?? presetFor('fee_card').make()
    // a design with challan parts: each student's challan to pay now + the fee settings (banks, note)
    let challanOf = null
    let settings = null
    if (designHasChallan(design)) {
      const sessionId = (Array.isArray(params) ? params[0] : params)?.sessionId
      const ids = [...cards.keys()]
      const found = []
      const st = await getFeeSettingsService(campusId)
      if (!st.success) { setBusy(false); toast.error(st.message); return }
      settings = st.data?.settings
      // every challan of the students (a few at a time: at most 500 rows per call)
      for (let i = 0; i < ids.length; i += 30) {
        const r = await listFeeChallansService(campusId, { sessionId, enrollmentIds: ids.slice(i, i + 30).join(','), limit: 500 })
        if (!r.success) { setBusy(false); toast.error(r.message); return }
        found.push(...(r.data?.data ?? []))
      }
      challanOf = (enrollmentId) => pickChallan(found.filter((c) => c.enrollmentId === enrollmentId))
    }
    setBusy(false)
    const dataOf = (c) => {
      const card = feeCardData(tpl.common, c)
      if (!challanOf) return card
      const ch = challanOf(c.enrollmentId)
      // no challan yet: challan parts blank, the card's months table kept
      if (!ch) {
        const none = noChallanData(settings)
        return { ...card, ...none, _rows: { ...card._rows, ...none._rows }, _totals: { ...card._totals, ...none._totals } }
      }
      // the challan's fields + the card (its months table and fee_* totals)
      return challanWithFeeCard(challanData(tpl.common, ch, settings), { ...c, data: card })
    }
    print(<CardPrint design={design} cards={[...cards.values()].map((c) => ({ key: c.enrollmentId, data: dataOf(c) }))} />)
  }
  return { printFeeCards, busy: busy || !tpl.ready }
}
