import { classLabelText } from '@/modules/homework/utils/labels'
import { longDate, methodLabel, rupees } from '../utils/feeFormat'

// A payment receipt (A4 portrait, top half: school copy and parent copy one under the other).
export default function ReceiptSheet({ challan, payment, settings, titleUrl }) {
  // Balance right after THIS payment (later payments not counted).
  const paidUpTo = challan.payments
    .filter((p) => !p.voided && p.id <= payment.id)
    .reduce((sum, p) => sum + p.amount, 0)
  const balanceAfter = Math.max(0, Math.round((challan.total - paidUpTo) * 100) / 100)
  return (
    <div className="fee-page space-y-[8mm] text-[11px] text-black">
      {['Parent copy', 'School copy'].map((copy) => (
        <div key={copy} className="border border-black p-[4mm]">
          {titleUrl
            ? <img src={titleUrl} alt="" className="mb-1 w-full object-contain" style={{ maxHeight: '22mm' }} />
            : <p className="text-center text-base font-bold uppercase">{settings?.campus?.name ?? 'Fee receipt'}</p>}
          <div className="my-1 flex items-center justify-between border-y border-black py-0.5 font-semibold">
            <span>FEE RECEIPT {payment.receiptNo}</span><span className="uppercase">{copy}</span>
          </div>
          <table className="w-full">
            <tbody>
              <R k="Date" v={longDate(payment.paymentDate)} />
              <R k="Student" v={`${challan.student?.fullName ?? ''} (GR ${challan.student?.grNo ?? ''})`} />
              <R k="Father" v={challan.student?.fatherName} />
              <R k="Class" v={challan.class ? classLabelText(challan.class.className, challan.class.sectionName) : ''} />
              <R k="Challan" v={`${challan.challanNo} · ${challan.period}`} />
              <R k="Amount received" v={<b className="text-sm">{rupees(payment.amount)}</b>} />
              <R k="Paid by" v={`${methodLabel(payment.method)}${payment.referenceNo ? ` · Ref ${payment.referenceNo}` : ''}`} />
              {payment.accountName && <R k="Paid into" v={`${payment.accountName}${payment.accountNo ? ` · A/c ${payment.accountNo}` : ''}`} />}
              <R k="Balance after this payment" v={rupees(balanceAfter)} />
              {payment.voided && <R k="VOIDED" v={payment.voidReason} />}
            </tbody>
          </table>
          <div className="mt-6 flex justify-between text-[10px]">
            <span>Received by: {payment.receivedByName ?? ''}</span>
            <span className="border-t border-black px-3">Signature / stamp</span>
          </div>
        </div>
      ))}
    </div>
  )
}

const R = ({ k, v }) => (
  <tr>
    <td className="w-[38mm] py-0.5 pr-2 align-top font-semibold">{k}</td>
    <td className="py-0.5 align-top">{v ?? ''}</td>
  </tr>
)
