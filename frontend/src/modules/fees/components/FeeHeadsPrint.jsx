import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { rupees } from '../utils/feeFormat'
import ReportTitle from '@/components/print/ReportTitle'

const CATEGORY_LABEL = { fees: 'Fees', facilities: 'Facilities', fines: 'Fines' }
const CHARGED = { monthly: 'Every month', yearly: 'Once a year', once: 'One time' }
const cell = 'border border-black px-1.5 py-0.5'

// Fee setup → Fee heads → Print: the campus's fee heads (category, how often charged, active) and the
// class fees of the session (a row per class, a column per fee head that some class pays, the
// monthly total). Printed on the campus letterhead, A4 lying (report: 11px text).
export default function FeeHeadsPrint({ heads, classes, amounts, titleUrl, campusName, sessionName }) {
  const used = heads.filter((h) => h.is_active && classes.some((c) => amounts?.[c.id]?.[h.id] > 0))
  const monthly = (c) => used.filter((h) => h.frequency === 'monthly').reduce((t, h) => t + (amounts?.[c.id]?.[h.id] ?? 0), 0)
  const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <div className="fee-page report-print space-y-3 text-black">
      <ReportTitle titleUrl={titleUrl} maxHeight="26mm" />
      <div className="flex items-end justify-between">
        <h2 className="text-base font-bold">Fee heads and class fees{campusName ? ` · ${campusName}` : ''}</h2>
        <p>{sessionName ? `Session ${sessionName} · ` : ''}Printed {today}</p>
      </div>

      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-gray-100 text-left">
            <th className={cell}>Sr.</th><th className={cell}>Fee head</th><th className={cell}>Category</th>
            <th className={cell}>Charged</th><th className={cell}>Printed on</th><th className={cell}>Status</th>
          </tr>
        </thead>
        <tbody>
          {heads.map((h, i) => (
            <tr key={h.id}>
              <td className={cell}>{i + 1}</td>
              <td className={`${cell} font-semibold`}>{h.name}</td>
              <td className={cell}>{CATEGORY_LABEL[h.category] ?? h.category}</td>
              <td className={cell}>{CHARGED[h.frequency] ?? h.frequency}</td>
              <td className={cell}>{h.challan_group ? `${h.challan_group} challan` : 'Main fee challan'}</td>
              <td className={cell}>{h.is_active ? 'Active' : 'Inactive'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="font-semibold">Class fees{sessionName ? ` (${sessionName})` : ''}</p>
      {used.length === 0 ? <p>No class fees are set for this session.</p> : (
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-gray-100">
              <th className={`${cell} text-left`}>Class</th>
              {used.map((h) => (
                <th key={h.id} className={`${cell} text-right`}>
                  {h.name}
                  {h.frequency !== 'monthly' && <span className="block font-normal">({CHARGED[h.frequency]?.toLowerCase()})</span>}
                </th>
              ))}
              <th className={`${cell} text-right`}>Monthly total</th>
            </tr>
          </thead>
          <tbody>
            {classes.map((c) => (
              <tr key={c.id}>
                <td className={`${cell} font-semibold`}><RichText text={classNameText(c.name)} ordinal /></td>
                {used.map((h) => {
                  const v = amounts?.[c.id]?.[h.id]
                  return <td key={h.id} className={`${cell} text-right tabular-nums`}>{v > 0 ? rupees(v) : '—'}</td>
                })}
                <td className={`${cell} text-right font-semibold tabular-nums`}>{monthly(c) > 0 ? rupees(monthly(c)) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
