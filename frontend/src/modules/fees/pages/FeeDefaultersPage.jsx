import { useState } from 'react'
import { useNavigate, useOutletContext, useSearchParams } from 'react-router'
import { Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import ParentContacts from '@/modules/attendance/components/ParentContacts'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { feeDefaultersService } from '../services/feeOffice.service'
import { longDate, periodOf, rupees } from '../utils/feeFormat'
import { usePrintJob } from '../components/FeePrint'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'
import ReportTitle from '@/components/print/ReportTitle'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'

// Fees → Defaulters: students whose challan is past its due date and not fully paid, biggest
// amount first, with how many months, the late fine waiting and the parents' numbers. One row per
// student; a promoted student is listed in the new session, with the old session's unpaid months.
export default function FeeDefaultersPage() {
  const ctx = useOutletContext()
  if (ctx.campusId !== 'all') return <FeeDefaultersPageCampus {...ctx} />
  // "Both campuses": each campus's report, one after the other (each prints on its own letterhead)
  return (
    <div className="space-y-6">
      {(ctx.campuses ?? []).map((c) => (
        <section key={c.id} className="space-y-3 rounded-2xl border border-border p-3">
          <h2 className="text-base font-semibold">{c.name}</h2>
          <FeeDefaultersPageCampus {...ctx} campusId={c.id} campusQuery={`?campus=${c.id}`} />
        </section>
      ))}
    </div>
  )
}

function FeeDefaultersPageCampus({ campusId, sessionId, campusQuery }) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const classKey = params.get('class') || 'all'
  // Filters (URL): fee pending at least (Rs), at least N months pending.
  const range = { minBalance: params.get('min') || '', minMonths: params.get('months') || '' }
  const rangeParams = Object.fromEntries(Object.entries(range).filter(([, v]) => v !== ''))
  const { data, error, loading } = useFeeQuery(`${campusId}|${sessionId}|defaulters|${JSON.stringify(rangeParams)}`,
    () => feeDefaultersService(campusId, { sessionId, ...rangeParams }))
  const [draft, setDraft] = useState(null)
  const [draftFor, setDraftFor] = useState(null)
  const rangeKey = JSON.stringify(range)
  if (draftFor !== rangeKey) { setDraftFor(rangeKey); setDraft(range) }
  const applyRange = (next = draft) => {
    const p = new URLSearchParams(params)
    const map = { minBalance: 'min', minMonths: 'months' }
    for (const [k, q] of Object.entries(map)) { if (next[k]) p.set(q, next[k]); else p.delete(q) }
    setParams(p, { replace: true })
  }
  const anyRange = Object.keys(rangeParams).length > 0
  const { print, portal } = usePrintJob()
  const branding = useSheetBranding(campusId)

  const all = data?.rows ?? []
  const classes = [...new Map(all.map((r) => [`${r.class.classGroupId}-${r.class.sectionId}`, r.class])).entries()]
    .sort((a, b) => a[1].level - b[1].level || String(a[1].sectionName).localeCompare(String(b[1].sectionName)))
  const sort = useTableSort(classKey === 'all' ? all : all.filter((r) => `${r.class.classGroupId}-${r.class.sectionId}` === classKey), {
    name: (r) => r.student.fullName, cls: (r) => `${String(r.class.level ?? '').padStart(3, '0')} ${r.class.className} ${r.class.sectionName ?? ''}`,
    months: (r) => r.monthsPending, since: (r) => r.dueDate, owed: (r) => r.balance, parent: (r) => r.student.fatherName,
  })
  const rows = sort.rows // the print follows the order chosen on screen
  const total = rows.reduce((s, r) => s + r.balance, 0)

  const setClass = (v) => {
    const next = new URLSearchParams(params)
    if (v === 'all') next.delete('class')
    else next.set('class', v)
    setParams(next, { replace: true })
  }
  const open = (r) => navigate(`/portal/fees/collect${campusQuery || '?'}${campusQuery ? '&' : ''}student=${r.enrollmentId}`)

  const table = (forPrint) => (
    <table className={cn('w-full text-sm', forPrint && 'border-collapse text-[11px] text-black')}>
      <thead>
        <tr className={cn('text-left', forPrint ? '' : 'border-b border-border text-xs text-muted-foreground')}>
          {[['name', 'Student'], ['cls', 'Class'], ['months', 'Months'], ['since', 'Since'], ['owed', 'Owed'], ['parent', 'Parent / guardian']].map(([k, h]) => (
            <SortHead key={k} sort={forPrint ? null : sort} k={k} className={cn('px-3 py-2 font-medium', forPrint && 'border border-black px-1.5 py-1', h === 'Owed' && 'text-right')}>{h}</SortHead>
          ))}
          {!forPrint && <th className="px-3 py-2" />}
        </tr>
      </thead>
      <tbody className={forPrint ? '' : 'divide-y divide-border'}>
        {rows.map((r) => (
          <tr key={r.enrollmentId} className={forPrint ? '' : 'align-top'}>
            <td className={cn('px-3 py-2', forPrint && 'border border-black px-1.5 py-1')}>
              <p className="font-medium">{r.student.fullName}</p>
              <p className="text-[11px] text-muted-foreground">{r.student.fatherName} · GR {r.student.grNo}</p>
            </td>
            <td className={cn('whitespace-nowrap px-3 py-2', forPrint && 'border border-black px-1.5 py-1')}>
              <RichText text={classLabelText(r.class.className, r.class.sectionName)} ordinal />
            </td>
            <td className={cn('px-3 py-2', forPrint && 'border border-black px-1.5 py-1', !forPrint && r.monthsPending > 1 && 'font-semibold text-red-600 dark:text-red-400')}>{r.monthsPending}</td>
            <td className={cn('whitespace-nowrap px-3 py-2 text-xs', forPrint && 'border border-black px-1.5 py-1')}>
              {(r.challans ?? [r]).map((c) => periodOf(c)).join(', ')}<br /><span className="text-muted-foreground">due {longDate(r.dueDate)} · {r.daysLate} day(s) late</span>
            </td>
            <td className={cn('px-3 py-2 text-right tabular-nums', forPrint && 'border border-black px-1.5 py-1')}>
              <span className="font-semibold text-red-600 dark:text-red-400">{rupees(r.balance)}</span>
              {r.pendingFine > 0 && <p className="text-[11px] text-muted-foreground">+ {rupees(r.pendingFine)} fine</p>}
            </td>
            <td className={cn('px-3 py-2', forPrint && 'border border-black px-1.5 py-1')}>
              <ParentContacts contacts={r.student.contacts} fatherName={r.student.fatherName} />
            </td>
            {!forPrint && (
              <td className="px-3 py-2 text-right">
                <Button type="button" size="xs" variant="outline" onClick={() => open(r)}>Collect</Button>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={classKey} onValueChange={setClass}>
          <SelectTrigger className="h-8 w-48">
            <SelectValue>{(v) => {
              if (v === 'all') return 'All classes'
              const c = classes.find(([k]) => k === v)?.[1]
              return c ? classLabelText(c.className, c.sectionName) : 'Class'
            }}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All classes</SelectItem>
            {classes.map(([k, c]) => <SelectItem key={k} value={k}>{classLabelText(c.className, c.sectionName)}</SelectItem>)}
          </SelectContent>
        </Select>
        {data && (
          <p className="text-sm">
            <span className="font-semibold">{new Set(rows.map((r) => r.enrollmentId)).size}</span> student(s) owe{' '}
            <span className="font-semibold text-red-600 dark:text-red-400">{rupees(total)}</span>
          </p>
        )}
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!rows.length}
          onClick={() => print(
            <div className="fee-page report-print space-y-2 text-black">
              <ReportTitle titleUrl={branding.titleUrl} branding={branding} />
              <h2 className="text-base font-bold">Fee defaulters · {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</h2>
              <p className="text-xs">{rows.length} student(s) · total owed {rupees(total)}</p>
              {table(true)}
            </div>,
          )}>
          <Printer className="mr-1.5 size-3.5" />Print list
        </Button>
      </div>

      {draft && (
        <form className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-card px-3 py-2"
          onSubmit={(e) => { e.preventDefault(); applyRange() }}>
          <div className="space-y-1">
            <p className="text-[11px] text-muted-foreground">Fee pending (at least Rs)</p>
            <Input type="number" min="0" className="h-8 w-36" value={draft.minBalance} onChange={(e) => setDraft((d) => ({ ...d, minBalance: e.target.value }))} />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] text-muted-foreground">Months pending (at least)</p>
            <Input type="number" min="1" max="24" className="h-8 w-24" value={draft.minMonths} onChange={(e) => setDraft((d) => ({ ...d, minMonths: e.target.value }))} />
          </div>
          <Button type="submit" size="sm">Apply</Button>
          {anyRange && (
            <Button type="button" size="sm" variant="ghost"
              onClick={() => applyRange({ minBalance: '', minMonths: '' })}>Clear</Button>
          )}
        </form>
      )}

      {loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {data && rows.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
          {anyRange ? 'Nobody matches these filters.' : 'No defaulters: every challan past its due date is paid.'}
        </div>
      )}
      {rows.length > 0 && <div className="overflow-x-auto rounded-2xl border border-border bg-card">{table(false)}</div>}
      {portal}
    </div>
  )
}
