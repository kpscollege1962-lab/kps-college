import { rupees } from '../utils/financeFormat'

// One payslip (half an A4 page; two fit on a page).
export default function PayslipSheet({ slip, period, campusName, titleUrl, status }) {
  const rows = [
    ['Basic pay', slip.basic],
    ...slip.allowances.map((l) => [l.name, l.amount]),
    ...(slip.bonus ? [['Bonus', slip.bonus]] : []),
  ]
  const ded = [
    ...slip.deductions.map((l) => [l.name, l.amount]),
    ...(slip.unpaidDeduction ? [[`Unpaid leave (${slip.unpaidDays} day${slip.unpaidDays === 1 ? '' : 's'})`, slip.unpaidDeduction]] : []),
    ...(slip.advanceRecovery ? [['Advance recovery', slip.advanceRecovery]] : []),
  ]
  return (
    <div className="mb-[6mm] break-inside-avoid border border-black p-[4mm] text-[11px] text-black" style={{ pageBreakInside: 'avoid' }}>
      {titleUrl ? <img src={titleUrl} alt="" className="mb-1 w-full object-contain" style={{ maxHeight: '20mm' }} /> : <p className="text-center text-sm font-bold uppercase">{campusName}</p>}
      <div className="my-1 flex justify-between border-y border-black py-0.5 font-semibold">
        <span>PAYSLIP · {period}</span><span>{status === 'paid' ? 'PAID' : 'NOT PAID YET'}</span>
      </div>
      <p className="mb-1"><b>Name:</b> {slip.staffName}</p>
      <div className="grid grid-cols-2 gap-[4mm]">
        <table className="w-full border-collapse">
          <thead><tr><th className="border border-black px-1 text-left" colSpan={2}>Earnings</th></tr></thead>
          <tbody>
            {rows.map(([k, v]) => <tr key={k}><td className="border border-black px-1">{k}</td><td className="border border-black px-1 text-right">{rupees(v)}</td></tr>)}
            <tr className="font-bold"><td className="border border-black px-1">Gross</td><td className="border border-black px-1 text-right">{rupees(slip.gross)}</td></tr>
          </tbody>
        </table>
        <table className="w-full border-collapse">
          <thead><tr><th className="border border-black px-1 text-left" colSpan={2}>Deductions</th></tr></thead>
          <tbody>
            {ded.length === 0 && <tr><td className="border border-black px-1" colSpan={2}>None</td></tr>}
            {ded.map(([k, v]) => <tr key={k}><td className="border border-black px-1">{k}</td><td className="border border-black px-1 text-right">{rupees(v)}</td></tr>)}
            <tr className="font-bold"><td className="border border-black px-1">Total</td><td className="border border-black px-1 text-right">{rupees(slip.totalDeductions)}</td></tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 border border-black p-1 text-sm font-bold">Net pay: {rupees(slip.net)}</p>
      {slip.note && <p className="mt-1">Note: {slip.note}</p>}
      <div className="mt-6 flex justify-between text-[10px]"><span className="border-t border-black px-3">Received by</span><span className="border-t border-black px-3">Accounts / stamp</span></div>
    </div>
  )
}
