import { classLabelText } from '@/modules/homework/utils/labels'
import { longDate, rupees } from '../utils/feeFormat'

const COPIES = ['Bank copy', 'School copy', 'Student copy']

// One challan on one A4 landscape page: three identical copies side by side.
export default function ChallanSheet({ challan, settings, titleUrl }) {
  return (
    <div className="fee-page grid grid-cols-3 gap-[6mm] text-[10.5px] leading-snug text-black">
      {COPIES.map((copy) => <Copy key={copy} copy={copy} challan={challan} settings={settings} titleUrl={titleUrl} />)}
    </div>
  )
}

function Copy({ copy, challan, settings, titleUrl }) {
  const campus = settings?.campus
  const fine = Number(settings?.lateFineAmount) || 0
  const hasFine = challan.items.some((i) => i.kind === 'fine')
  const lateTotal = challan.balance + (!hasFine && !challan.fineWaived && fine > 0 ? fine : 0)
  const cls = challan.class ? classLabelText(challan.class.className, challan.class.sectionName) : ''

  return (
    <div className="flex flex-col border border-black p-[3mm]" style={{ minHeight: '180mm' }}>
      {titleUrl
        ? <img src={titleUrl} alt="" className="mb-1 w-full object-contain" style={{ maxHeight: '22mm' }} />
        : <p className="text-center text-sm font-bold uppercase">{campus?.name ?? 'Fee challan'}</p>}
      {campus?.address && <p className="text-center text-[9px]">{campus.address}{campus.phone ? ` · ${campus.phone}` : ''}</p>}
      <div className="my-1 flex items-center justify-between border-y border-black py-0.5 font-semibold">
        <span>FEE CHALLAN</span><span className="uppercase">{copy}</span>
      </div>

      {(settings?.bankName || settings?.bankAccountNo) && (
        <p className="mb-1">
          <b>Bank:</b> {settings.bankName}{settings.bankAccountTitle ? `, ${settings.bankAccountTitle}` : ''}
          {settings.bankAccountNo ? <> · <b>A/C</b> {settings.bankAccountNo}</> : null}
        </p>
      )}

      <table className="mb-1 w-full">
        <tbody>
          <Row k="Challan no" v={challan.challanNo} />
          <Row k="Month" v={challan.period} />
          <Row k="Due date" v={longDate(challan.dueDate)} />
          <Row k="Student" v={challan.student?.fullName} />
          <Row k="Father" v={challan.student?.fatherName} />
          <Row k="GR no" v={challan.student?.grNo} />
          <Row k="Class" v={`${cls}${challan.class?.classNo ? ` · Roll ${challan.class.classNo}` : ''}`} />
        </tbody>
      </table>

      <table className="w-full border-collapse">
        <thead>
          <tr><th className="border border-black px-1 text-left">Description</th><th className="border border-black px-1 text-right">Amount</th></tr>
        </thead>
        <tbody>
          {challan.items.map((i) => (
            <tr key={i.id}>
              <td className="border border-black px-1">{i.label}</td>
              <td className="border border-black px-1 text-right">{rupees(i.amount)}</td>
            </tr>
          ))}
          <tr className="font-bold">
            <td className="border border-black px-1">Total</td>
            <td className="border border-black px-1 text-right">{rupees(challan.total)}</td>
          </tr>
          {challan.paid > 0 && (
            <>
              <tr><td className="border border-black px-1">Already paid</td><td className="border border-black px-1 text-right">{rupees(-challan.paid)}</td></tr>
              <tr className="font-bold"><td className="border border-black px-1">Balance</td><td className="border border-black px-1 text-right">{rupees(challan.balance)}</td></tr>
            </>
          )}
        </tbody>
      </table>

      <div className="mt-2 space-y-0.5 border border-black p-1">
        <p className="flex justify-between font-bold"><span>Payable by {longDate(challan.dueDate)}</span><span>{rupees(challan.balance)}</span></p>
        {lateTotal !== challan.balance && (
          <p className="flex justify-between"><span>Payable after due date</span><span>{rupees(lateTotal)}</span></p>
        )}
      </div>

      {settings?.challanNote && <p className="mt-2 text-[9px]">{settings.challanNote}</p>}
      <div className="mt-auto flex justify-between pt-6 text-[9px]">
        <span className="border-t border-black px-2">Depositor</span>
        <span className="border-t border-black px-2">Received by / stamp</span>
      </div>
    </div>
  )
}

const Row = ({ k, v }) => (
  <tr>
    <td className="w-[22mm] pr-1 align-top font-semibold">{k}</td>
    <td className="align-top">{v ?? ''}</td>
  </tr>
)
