import { useMemo } from 'react'
import { toast } from 'sonner'
import CardPrint from '@/modules/cards/components/CardPrint'
import { usePrintDesign } from '@/modules/cards/hooks/usePrintDesign'
import { challanData, challanWithFeeCard, clearanceData, designHasChallan, receiptData } from '@/modules/cards/utils/printoutData'
import { presetByKey } from '@/modules/cards/utils/presets'
import { feeCardsService, getFamilyService } from '../services/feeOffice.service'
import { myFeeCardService } from '../services/myFees.service'
import { onlyPart, partLabel, receiptChallan, slicesFor, variantKind } from '../utils/challanParts'
import ChallanSheet from '../components/ChallanSheet'
import FamilyChallanSheet from '../components/FamilyChallanSheet'
import ClearanceSlip from '../components/ClearanceSlip'
import ReceiptSheet from '../components/ReceiptSheet'

// a design holding {copy} is printed once per copy (parent / school …); without it, once
const copiesOf = (design, copies) => (JSON.stringify(design).includes('{copy') ? copies : [''])
// a challan design that shows the student's fee card (its months table or a {fee_…} field)
const usesFeeCard = (design) => {
  const json = JSON.stringify(design ?? '')
  return json.includes('"source":"months"') || json.includes('{fee_')
}

// Fee challans, receipts and fee clearance slips in the design chosen in Cards & certificates →
// Printouts; none chosen = the software's own sheets. Each function returns the node to print
// (usePrintJob's print): challans on A4 landscape, the rest portrait. A challan design showing the
// student's fee card ("Fee challan + fee card") needs challansReady (loads the cards first).
// mine = the signed-in student's own challans (My fees): their fee card comes from /me
export function useFeePrintouts(campusId, { mine = false } = {}) {
  const challan = usePrintDesign(campusId, 'fee_challan')
  const receipt = usePrintDesign(campusId, 'fee_receipt')
  const clearance = usePrintDesign(campusId, 'clearance_slip')
  const feeCard = usePrintDesign(campusId, 'fee_card')
  const chosenIsCash = Boolean(challan.design) && usesFeeCard(challan.design)
  // the campus's fee card design when it also holds the challan (the client's "Fee challan + fee card
  // (cash)" saved as the fee card): the cash challan prints in it too, so both prints look the same
  const cardIsCash = Boolean(feeCard.design) && designHasChallan(feeCard.design)

  // The print menu's two kinds of challan (variant): 'bank' = three copies (bank / school / student),
  // 'cash' = school copy + the student's fee card. The design chosen in Printouts prints for its own
  // kind; the other kind prints the fee card design when it holds a challan (cash), else the
  // ready-made design. No variant = the Printouts choice.
  const bankDesign = useMemo(() => presetByKey('fee-challan').make(), [])
  const cashDesign = useMemo(() => presetByKey('fee-challan-card').make(), [])
  const designFor = (v) => {
    const variant = variantKind(v)
    if (variant === 'cash') return chosenIsCash ? challan.design : cardIsCash ? feeCard.design : cashDesign
    if (variant === 'bank') return chosenIsCash ? bankDesign : challan.design // null = the built-in sheet
    return challan.design
  }
  // the school / campus details and signatures of the design printed
  const commonFor = (variant) => (variantKind(variant) === 'cash' && !chosenIsCash && cardIsCash ? feeCard.common : challan.common)

  // the fee cards of the challans' students (enrollmentId -> card); null = the design has none.
  // Throws when they cannot be loaded.
  const loadFeeCards = async (list, variant) => {
    const design = designFor(variant)
    if (!design || !usesFeeCard(design) || !list.length) return null
    const cards = new Map()
    if (mine) {
      const r = await myFeeCardService()
      if (!r.success) throw new Error(r.message)
      // also the cards of the sessions before (an old unpaid challan prints with its own)
      for (const card of r.data.cards ?? [r.data.card]) if (card) cards.set(card.enrollmentId, card)
      return cards
    }
    const bySession = new Map()
    for (const c of list) {
      if (!c.sessionId || !c.enrollmentId) continue
      bySession.set(c.sessionId, [...new Set([...(bySession.get(c.sessionId) ?? []), c.enrollmentId])])
    }
    for (const [sessionId, ids] of bySession) {
      for (let i = 0; i < ids.length; i += 500) {
        const r = await feeCardsService(campusId, { sessionId, enrollmentIds: ids.slice(i, i + 500).join(',') })
        if (!r.success) throw new Error(r.message)
        for (const card of r.data.cards ?? []) cards.set(card.enrollmentId, card)
      }
    }
    return cards
  }

  // list = challans carrying { student, class }; feeCards = loadFeeCards(list, variant) (designs with a fee card)
  // variant ':split' = each challan as its category slips (a list already split stays as it is)
  const challans = (list, settings, titleUrl, feeCards = null, variant) => {
    const design = designFor(variant)
    const sheets = list.some((c) => c.sliceKey) ? list : slicesFor(list, variant)
    return design
      ? <CardPrint design={design} cards={sheets.map((c) => ({
          key: c.sliceKey ?? c.id, data: challanWithFeeCard(challanData(commonFor(variant), c, settings), feeCards?.get(c.enrollmentId)),
        }))} />
      : <>{sheets.map((c) => <ChallanSheet key={c.sliceKey ?? c.id} challan={c} settings={settings} titleUrl={titleUrl} />)}</>
  }

  // the same, loading the fee cards first when the design shows one; null = could not load (told)
  const challansReady = async (list, settings, titleUrl, variant) => {
    try {
      return challans(list, settings, titleUrl, await loadFeeCards(list, variant), variant)
    } catch (err) {
      toast.error(err?.message || 'Could not load the fee card')
      return null
    }
  }

  // Printing ONE challan: on a family challan the brothers / sisters of that month (both campuses)
  // print together on the family sheet, like "Print" of the whole list; otherwise the challan alone.
  // null = could not load (told).
  const challanOrFamily = async (c, settings, titleUrl, variant, sessionId) => {
    const only = onlyPart(variant)
    if (only && !slicesFor([c], variant).length) {
      toast.error(`${c.challanNo} has no ${partLabel(only)} slip: nothing of that kind is on it`)
      return null
    }
    if (c.familyNo && sessionId) {
      const r = await getFamilyService(campusId, c.familyNo, { sessionId, group: c.group || 'main' })
      if (!r.success) { toast.error(r.message || 'Could not load the family challan'); return null }
      // the children's challans of that month and the same challan group (main fee / Transport …)
      const kids = (r.data?.challans ?? []).filter((x) => x.month === c.month && x.year === c.year && (x.group || '') === (c.group || '') && x.status !== 'carried')
      if (kids.length > 1) {
        // Individual: a family sheet per slip (the children's Fees slips together, their Transport …)
        const bySlip = new Map()
        for (const k of slicesFor(kids, variant)) bySlip.set(k.group || '', [...(bySlip.get(k.group || '') ?? []), k])
        const sheets = [...bySlip.entries()].map(([g, list]) => <FamilyChallanSheet key={g || 'main'} challans={list} settings={settings} titleUrl={titleUrl} />)
        // a chosen challan design prints without page margins: keep the family sheet's own margin
        return designFor(variant) ? <div style={{ padding: '8mm' }}>{sheets}</div> : <>{sheets}</>
      }
    }
    return challansReady([c], settings, titleUrl, variant)
  }

  // pairs = [{ challan (with student, class, payments), payment }]
  const receipts = (all, settings, titleUrl) => {
    const pairs = all.map(({ challan: c, payment }) => ({ challan: receiptChallan(c, payment), payment }))
    if (!receipt.design) {
      return <>{pairs.map(({ challan: c, payment }) => <ReceiptSheet key={payment.id} challan={c} payment={payment} settings={settings} titleUrl={titleUrl} signs={receipt.common} />)}</>
    }
    const copies = copiesOf(receipt.design, ['Parent copy', 'School copy'])
    return (
      <CardPrint design={receipt.design} cards={pairs.flatMap(({ challan: c, payment }) => copies.map((copy) => ({
        key: `${payment.id}-${copy}`, data: { ...receiptData(receipt.common, c, payment), copy },
      })))} />
    )
  }

  const clearanceSlip = (student, cl, campusName, titleUrl) => {
    if (!clearance.design) return <ClearanceSlip student={student} clearance={cl} campusName={campusName} titleUrl={titleUrl} signs={clearance.common} />
    const copies = copiesOf(clearance.design, ['Student copy', 'Office copy'])
    return (
      <CardPrint design={clearance.design} cards={copies.map((copy) => ({
        key: `${cl.id}-${copy}`, data: { ...clearanceData(clearance.common, student, cl), copy },
      }))} />
    )
  }

  return {
    challans, challansReady, challanOrFamily, loadFeeCards, receipts, clearanceSlip,
    challanDesigned: Boolean(challan.design),
    designedFor: (variant) => Boolean(designFor(variant)),
    // the kind the Printouts choice prints (the print menu marks it "usual")
    defaultVariant: chosenIsCash ? 'cash' : 'bank',
    ready: challan.ready && receipt.ready && clearance.ready && feeCard.ready,
  }
}
