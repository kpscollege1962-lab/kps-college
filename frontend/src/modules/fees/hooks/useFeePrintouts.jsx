import CardPrint from '@/modules/cards/components/CardPrint'
import { usePrintDesign } from '@/modules/cards/hooks/usePrintDesign'
import { challanData, clearanceData, receiptData } from '@/modules/cards/utils/printoutData'
import ChallanSheet from '../components/ChallanSheet'
import ClearanceSlip from '../components/ClearanceSlip'
import ReceiptSheet from '../components/ReceiptSheet'

// a design holding {copy} is printed once per copy (parent / school …); without it, once
const copiesOf = (design, copies) => (JSON.stringify(design).includes('{copy') ? copies : [''])

// Fee challans, receipts and fee clearance slips in the design chosen in Cards & certificates →
// Printouts; none chosen = the software's own sheets. Each function returns the node to print
// (usePrintJob's print): challans on A4 landscape, the rest portrait.
export function useFeePrintouts(campusId) {
  const challan = usePrintDesign(campusId, 'fee_challan')
  const receipt = usePrintDesign(campusId, 'fee_receipt')
  const clearance = usePrintDesign(campusId, 'clearance_slip')

  // list = challans carrying { student, class }
  const challans = (list, settings, titleUrl) => (challan.design
    ? <CardPrint design={challan.design} cards={list.map((c) => ({ key: c.id, data: challanData(challan.common, c, settings) }))} />
    : <>{list.map((c) => <ChallanSheet key={c.id} challan={c} settings={settings} titleUrl={titleUrl} />)}</>)

  // pairs = [{ challan (with student, class, payments), payment }]
  const receipts = (pairs, settings, titleUrl) => {
    if (!receipt.design) {
      return <>{pairs.map(({ challan: c, payment }) => <ReceiptSheet key={payment.id} challan={c} payment={payment} settings={settings} titleUrl={titleUrl} />)}</>
    }
    const copies = copiesOf(receipt.design, ['Parent copy', 'School copy'])
    return (
      <CardPrint design={receipt.design} cards={pairs.flatMap(({ challan: c, payment }) => copies.map((copy) => ({
        key: `${payment.id}-${copy}`, data: { ...receiptData(receipt.common, c, payment), copy },
      })))} />
    )
  }

  const clearanceSlip = (student, cl, campusName, titleUrl) => {
    if (!clearance.design) return <ClearanceSlip student={student} clearance={cl} campusName={campusName} titleUrl={titleUrl} />
    const copies = copiesOf(clearance.design, ['Student copy', 'Office copy'])
    return (
      <CardPrint design={clearance.design} cards={copies.map((copy) => ({
        key: `${cl.id}-${copy}`, data: { ...clearanceData(clearance.common, student, cl), copy },
      }))} />
    )
  }

  return {
    challans, receipts, clearanceSlip,
    challanDesigned: Boolean(challan.design),
    ready: challan.ready && receipt.ready && clearance.ready,
  }
}
