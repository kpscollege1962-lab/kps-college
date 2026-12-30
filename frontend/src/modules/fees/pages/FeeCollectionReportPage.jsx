import { useOutletContext, useSearchParams } from 'react-router'
import { Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { toLocalDateString } from '@/lib/dateUtils'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { feeCollectionService } from '../services/feeOffice.service'
import { longDate, methodLabel, periodOf, rupees } from '../utils/feeFormat'
import { usePrintJob } from '../components/FeePrint'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'
import ReportTitle from '@/components/print/ReportTitle'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'

const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '')

// Fees → Collection report: money received between two dates (default today): total, by method,
// by who received it, by day, and every receipt (voided ones struck through, not counted).
export default function FeeCollectionReportPage() {
  const ctx = useOutletContext()
  if (ctx.campusId !== 'all') return <FeeCollectionReportPageCampus {...ctx} />
  // "Both campuses": each campus's report, one after the other (each prints on its own letterhead)
  return (
    <div className="space-y-6">
      {(ctx.campuses ?? []).map((c) => (
        <section key={c.id} className="space-y-3 rounded-2xl border border-border p-3">
          <h2 className="text-base font-semibold">{c.name}</h2>
          <FeeCollectionReportPageCampus {...ctx} campusId={c.id} campusQuery={`?campus=${c.id}`} />
        </section>
      ))}
    </div>
  )
}

function FeeCollectionReportPageCampus({ campusId }) {
  const [params, setParams] = useSearchParams()
  const today = toLocalDateString()
  const from = isDay(params.get('from')) ? params.get('from') : today
  const to = isDay(params.get('to')) ? params.get('to') : from
  const set = (k, v) => {
    const next = new URLSearchParams(params)
    next.set(k, v)
    if (k === 'from' && (params.get('to') ?? from) < v) next.set('to', v)
    setParams(next, { replace: true })
  }
  const monthStart = `${today.slice(0, 8)}01`

  const { data, error, loading } = useFeeQuery(`${campusId}|${from}|${to}`, () => feeCollectionService(campusId, { from, to }))
  const { print, portal } = usePrintJob()
  const branding = useSheetBranding(campusId)
  const sort = useTableSort(data?.receipts, {
    receipt: (r) => r.receiptNo, date: (r) => r.date, name: (r) => r.student.fullName, cls: (r) => `${r.class.className} ${r.class.sectionName ?? ''}`,
    challan: (r) => r.challanNo, method: (r) => methodLabel(r.method), by: (r) => r.receivedByName, amount: (r) => r.amount,
  })

  const report = (forPrint) => data && (
    <div className={cn('space-y-3', forPrint && 'fee-page report-print text-[11px] text-black')}>
      {forPrint && <ReportTitle titleUrl={branding.titleUrl} branding={branding} />}
      {forPrint && <h2 className="text-base font-bold">Fee collection · {longDate(from)}{from !== to ? ` to ${longDate(to)}` : ''}</h2>}
      <div className={cn('grid gap-2', forPrint ? 'grid-cols-3' : 'grid-cols-1 sm:grid-cols-3')}>
        <Box title="Total received">
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">{rupees(data.total)}</p>
          <p className="text-xs text-muted-foreground">{data.count} receipt(s){data.voidedCount ? ` · ${data.voidedCount} voided` : ''}</p>
        </Box>
        <Box title="By method">{data.byMethod.map((m) => <Line key={m.method} k={methodLabel(m.method)} v={rupees(m.amount)} />)}</Box>
        <Box title="Received by">{data.byReceiver.map((r) => <Line key={r.name} k={r.name} v={rupees(r.amount)} />)}</Box>
      </div>
      {data.byDay.length > 1 && (
        <Box title="By day">{data.byDay.map((d) => <Line key={d.date} k={longDate(d.date)} v={rupees(d.amount)} />)}</Box>
      )}
      <div className={cn(!forPrint && 'overflow-x-auto rounded-2xl border border-border bg-card')}>
        <table className={cn('w-full', forPrint ? 'border-collapse' : 'text-sm')}>
          <thead>
            <tr className={cn('text-left', !forPrint && 'border-b border-border text-xs text-muted-foreground')}>
              {[['receipt', 'Receipt'], ['date', 'Date'], ['name', 'Student'], ['cls', 'Class'], ['challan', 'Challan'], ['method', 'Method'], ['by', 'By'], ['amount', 'Amount']].map(([k, h]) => (
                <SortHead key={k} sort={forPrint ? null : sort} k={k} className={cn('px-3 py-2 font-medium', forPrint && 'border border-black px-1 py-0.5', h === 'Amount' && 'text-right')}>{h}</SortHead>
              ))}
            </tr>
          </thead>
          <tbody className={forPrint ? '' : 'divide-y divide-border'}>
            {sort.rows.map((r) => {
              const cell = cn('px-3 py-1.5', forPrint && 'border border-black px-1 py-0.5', r.voided && 'text-muted-foreground line-through')
              return (
                <tr key={r.id}>
                  <td className={cn(cell, 'font-mono text-xs')}>{r.receiptNo}</td>
                  <td className={cn(cell, 'whitespace-nowrap')}>{longDate(r.date)}</td>
                  <td className={cell}>{r.student.fullName} <span className="text-[11px] text-muted-foreground">GR {r.student.grNo}</span></td>
                  <td className={cn(cell, 'whitespace-nowrap')}><RichText text={classLabelText(r.class.className, r.class.sectionName)} ordinal /></td>
                  <td className={cn(cell, 'whitespace-nowrap text-xs')}>{r.challanNo} · {periodOf(r)}</td>
                  <td className={cell}>{methodLabel(r.method)}{r.referenceNo ? ` · ${r.referenceNo}` : ''}</td>
                  <td className={cell}>{r.receivedByName}</td>
                  <td className={cn(cell, 'text-right tabular-nums')}>{rupees(r.amount)}{r.voided ? ' (void)' : ''}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">From</Label>
          <Input type="date" value={from} max={today} onChange={(e) => e.target.value && set('from', e.target.value)} className="h-8 w-40" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">To</Label>
          <Input type="date" value={to} min={from} max={today} onChange={(e) => e.target.value && set('to', e.target.value)} className="h-8 w-40" />
        </div>
        <Button type="button" size="sm" variant="ghost" onClick={() => setParams({}, { replace: true })}>Today</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setParams({ from: monthStart, to: today }, { replace: true })}>This month</Button>
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!data?.receipts.length} onClick={() => print(report(true))}>
          <Printer className="mr-1.5 size-3.5" />Print
        </Button>
      </div>
      {loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {data && data.receipts.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">No payments received in these dates.</div>
      )}
      {data && data.receipts.length > 0 && report(false)}
      {portal}
    </div>
  )
}

const Box = ({ title, children }) => (
  <div className="rounded-xl border border-border bg-card px-3 py-2">
    <p className="mb-1 text-[11px] text-muted-foreground">{title}</p>
    {children}
  </div>
)
const Line = ({ k, v }) => <p className="flex justify-between gap-3 text-sm"><span>{k}</span><span className="font-semibold tabular-nums">{v}</span></p>
