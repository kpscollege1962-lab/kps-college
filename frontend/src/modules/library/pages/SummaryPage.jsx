import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { toLocalDateString } from '@/lib/dateUtils'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'
import { librarySummaryService } from '../api/library.api'
import { fmtDay, rs } from '../utils/libraryFormat'
import LibrarySummaryTiles from '../components/LibrarySummary'

// Summary of the library record: stock, loans, overdue, fines (a period: default this month),
// categories, most borrowed; printable with the letterhead.
export default function SummaryPage() {
  const { campusId } = useOutletContext()
  const today = toLocalDateString()
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`)
  const [to, setTo] = useState(today)
  const q = useFeeQuery(`${campusId}|lib-summary|${from}|${to}`, () => librarySummaryService(campusId, { from, to }))
  const printer = usePrintJob()
  const branding = useSheetBranding(campusId)
  const s = q.data
  const tables = (forPrint) => (
    <div className={forPrint ? 'space-y-3 text-[11px] text-black' : 'grid gap-3 lg:grid-cols-2'}>
      <div className={forPrint ? '' : 'rounded-2xl border border-border bg-card'}>
        <p className="px-3 py-2 text-sm font-semibold">By category</p>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-muted-foreground">{['Category', 'Titles', 'Copies', 'Lent out'].map((h) => <th key={h} className={forPrint ? 'border border-black px-1' : 'px-3 py-1.5 font-medium'}>{h}</th>)}</tr></thead>
          <tbody>{s.byCategory.map((r) => (
            <tr key={r.category}>{[r.category, r.titles, r.copies, r.issued].map((v, i) => <td key={i} className={forPrint ? 'border border-black px-1' : 'border-t border-border px-3 py-1.5'}>{v}</td>)}</tr>
          ))}</tbody>
        </table>
      </div>
      <div className={forPrint ? '' : 'rounded-2xl border border-border bg-card'}>
        <p className="px-3 py-2 text-sm font-semibold">Most borrowed ({fmtDay(s.from)} – {fmtDay(s.to)})</p>
        {!s.mostBorrowed.length && <p className="px-3 pb-3 text-sm text-muted-foreground">No loans in the period.</p>}
        <table className="w-full text-sm"><tbody>{s.mostBorrowed.map((r, i) => (
          <tr key={r.id}>{[`${i + 1}.`, r.title, r.author ?? '', `${r.loans}×`].map((v, j) => <td key={j} className={forPrint ? 'border border-black px-1' : 'border-t border-border px-3 py-1.5'}>{v}</td>)}</tr>
        ))}</tbody></table>
      </div>
    </div>
  )
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-muted-foreground">From<Input type="date" className="h-8 w-40" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
        <label className="text-xs text-muted-foreground">To<Input type="date" className="h-8 w-40" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!s || printer.printing}
          onClick={() => printer.print(
            <div className="fee-page report-print space-y-3 text-black">
              {branding.titleUrl ? <img src={branding.titleUrl} alt="" className="w-full object-contain" style={{ maxHeight: '18mm' }} /> : null}
              <h2 className="text-base font-bold">Library summary · {fmtDay(s.from)} to {fmtDay(s.to)}</h2>
              <table className="w-full border-collapse text-[11px]"><tbody>
                {[['Titles', s.titles], ['Copies (not withdrawn)', s.copies.total], ['On the shelf', s.copies.available], ['Lent out now', s.onLoan], ['Overdue now', s.overdue],
                  ['Lost copies', s.copies.lost], ['Damaged copies', s.copies.damaged], ['Lent in the period', s.issuedInPeriod], ['Returned in the period', s.returnedInPeriod],
                  ['Fines collected in the period', rs(s.finesCollected)], ['Fines waived in the period', rs(s.finesWaived)], ['Unpaid fines now', rs(s.unpaidFines)]].map(([k, v]) => (
                  <tr key={k}><td className="border border-black px-1">{k}</td><td className="border border-black px-1 text-right">{v}</td></tr>
                ))}
              </tbody></table>
              {tables(true)}
            </div>, 'portrait')}>
          <Printer className="mr-1.5 size-3.5" />Print summary
        </Button>
      </div>
      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {s && (
        <>
          <LibrarySummaryTiles s={s} />
          <p className="text-xs text-muted-foreground">Stock: {s.copies.available} on the shelf · {s.copies.issued} lent out · {s.copies.lost} lost · {s.copies.damaged} damaged · {s.copies.withdrawn} withdrawn. Fines waived in the period: {rs(s.finesWaived)}.</p>
          {tables(false)}
        </>
      )}
      {printer.portal}
    </div>
  )
}
