import { Link } from 'react-router'
import { useAbility } from '@casl/react'
import { FileBadge, Printer } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { templatesService } from '@/modules/cards/services/cards.service'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { leaversReportService } from '../services/feeOffice.service'
import { usePrintJob } from './FeePrint'
import { longDate, rupees } from '../utils/feeFormat'
import ReportTitle from '@/components/print/ReportTitle'

const STATES = [
  { id: 'all', label: 'All' },
  { id: 'blocked', label: 'SLC blocked' },
  { id: 'ready', label: 'Ready for SLC' },
  { id: 'issued', label: 'SLC issued' },
]
const TONE = {
  blocked: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  ready: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300',
  issued: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
}
const STATE_LABEL = { blocked: 'Blocked', ready: 'Ready to issue', issued: 'Issued' }
// a school leaving certificate design: a certificate whose name says "leaving" / SLC (same rule as the server)
const SLC_RE = /leaving|\bSLC\b/i
// passed out students (promoted from the last class) get the character certificate instead
const CHARACTER_RE = /character/i
const certName = (r) => (r.certificate === 'character' ? 'character certificate' : 'SLC')
const day = (iso) => (iso ? longDate(String(iso).slice(0, 10)) : '')
const libraryText = (l) => (l.clear ? 'Clear' : [l.books ? `${l.books} book(s) out` : '', l.fines > 0 ? `fine ${rupees(l.fines)}` : ''].filter(Boolean).join(' · '))

// Fees → Clearance → "Students who left: SLC status": every student marked Left school /
// Transferred at the campus with what still stops the school leaving certificate (fees owed,
// fee account not closed, library books / fines) or the SLC issued. For the administration.
// URL (from the page): state, from, to, q; onOpen(studentId) opens the clearance card.
export default function LeaversReport({ campusId, campusName, q, state, from, to, set, onOpen, stamp }) {
  const printer = usePrintJob()
  const branding = useSheetBranding(campusId)
  const params = { status: state, ...(q ? { q } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) }
  const rep = useFeeQuery(`${campusId}|leavers|${JSON.stringify(params)}|${stamp}`, () => leaversReportService(campusId, params))
  const rows = rep.data?.rows ?? []
  const totals = rep.data?.totals
  // "Issue SLC" opens Cards & certificates → Issue cards with the leaving certificate and the student
  const ability = useAbility(AbilityContext)
  const canIssue = ability.can('create', 'CardIssue')
  const tpls = useFeeQuery(canIssue ? `${campusId}|slc-templates` : null, () => templatesService(campusId, false))
  const slcTemplate = (tpls.data?.templates ?? []).find((t) => t.kind === 'certificate' && SLC_RE.test(t.name ?? '')) ?? null
  const characterTemplate = (tpls.data?.templates ?? []).find((t) => t.kind === 'certificate' && !SLC_RE.test(t.name ?? '') && CHARACTER_RE.test(t.name ?? '')) ?? null
  const templateFor = (r) => (r.certificate === 'character' ? characterTemplate : slcTemplate)
  const issueLink = (r) => `/portal/cards/issue?campus=${campusId}&template=${templateFor(r).id}&student=${r.id}`
  const sort = useTableSort(rows, {
    name: (r) => r.fullName, cls: (r) => `${r.className ?? ''} ${r.sectionName ?? ''}`, left: (r) => r.leftOn,
    owed: (r) => r.owed, state: (r) => r.state,
  })
  const print = () => printer.print(
    <div className="fee-page report-print bg-white text-black">
      <ReportTitle titleUrl={branding.titleUrl} maxHeight="24mm" className="mb-2" />
      <h1 className="text-center text-lg font-bold uppercase">Students who left: SLC status{campusName ? ` · ${campusName}` : ''}</h1>
      <p className="mb-2 text-center text-xs">
        {STATES.find((s) => s.id === state)?.label}{from || to ? ` · left ${from ? `from ${day(from)}` : ''}${to ? ` to ${day(to)}` : ''}` : ''}
        {totals ? ` · ${totals.all} student(s): blocked ${totals.blocked}, ready ${totals.ready}, issued ${totals.issued} · fees owed ${rupees(totals.owed)}` : ''}
      </p>
      <table className="w-full border-collapse text-[11px]">
        <thead><tr>{['#', 'Student', 'GR No', 'Class', 'Left', 'Reason', 'Fees owed', 'Library', 'Fee account', 'SLC'].map((h) => <th key={h} className="border border-black px-1.5 py-1 text-left">{h}</th>)}</tr></thead>
        <tbody>
          {sort.rows.map((r, i) => (
            <tr key={r.enrollmentId}>
              <td className="border border-black px-1.5 py-1">{i + 1}</td>
              <td className="border border-black px-1.5 py-1">{r.fullName}<br /><span className="text-[10px]">{r.fatherName}</span></td>
              <td className="border border-black px-1.5 py-1">{r.grNo}</td>
              <td className="border border-black px-1.5 py-1"><RichText text={classLabelText(r.className, r.sectionName)} ordinal /></td>
              <td className="border border-black px-1.5 py-1">{r.enrollmentStatus === 'transferred' ? 'Transferred' : r.enrollmentStatus === 'passed_out' ? 'Passed out' : 'Left'} {day(r.leftOn)}</td>
              <td className="border border-black px-1.5 py-1">{r.reason ?? ''}</td>
              <td className="border border-black px-1.5 py-1">{r.owed > 0 ? rupees(r.owed) : '—'}</td>
              <td className="border border-black px-1.5 py-1">{libraryText(r.library)}</td>
              <td className="border border-black px-1.5 py-1">{r.feeAccount.closed ? `Closed ${day(r.feeAccount.closedAt)}` : 'Open'}</td>
              <td className="border border-black px-1.5 py-1">{r.slc ? `${r.certificate === 'character' ? 'Character certificate' : 'SLC'} issued ${day(r.slc.issuedOn)} (${r.slc.code})` : r.state === 'ready' ? `Ready: ${certName(r)}` : `Blocked: ${r.reasons.join('; ')}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>,
    'landscape',
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex gap-1 rounded-lg bg-muted p-0.5">
          {STATES.map((s) => (
            <button key={s.id} type="button" onClick={() => set({ state: s.id === 'all' ? null : s.id })}
              className={cn('rounded-md px-3 py-1 text-sm', state === s.id ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
              {s.label}{totals ? ` (${totals[s.id]})` : ''}
            </button>
          ))}
        </div>
        <label className="text-xs text-muted-foreground">Left from
          <Input type="date" className="mt-0.5 h-8 w-36" value={from ?? ''} onChange={(e) => set({ from: e.target.value || null })} />
        </label>
        <label className="text-xs text-muted-foreground">to
          <Input type="date" className="mt-0.5 h-8 w-36" value={to ?? ''} min={from ?? undefined} onChange={(e) => set({ to: e.target.value || null })} />
        </label>
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!rows.length} onClick={print}>
          <Printer className="mr-1 size-3.5" />Print
        </Button>
      </div>
      {totals && totals.all > 0 && (
        <p className="text-xs text-muted-foreground">
          {totals.all} student(s) left · fees still owed {rupees(totals.owed)}. The SLC is issued from Cards &amp; certificates once the fee account is closed and the library is clear; students who passed out (last class) get the character certificate instead.
        </p>
      )}
      {rep.error && <Alert variant="destructive"><AlertDescription>{rep.error}</AlertDescription></Alert>}
      {rep.loading ? <Skeleton className="h-40 w-full rounded-2xl" /> : !rows.length ? (
        <p className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">No student who left matches.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <SortHead sort={sort} k="name" className="px-3 py-2">Student</SortHead>
                <SortHead sort={sort} k="cls" className="px-3 py-2">Class</SortHead>
                <SortHead sort={sort} k="left" className="px-3 py-2">Left</SortHead>
                <SortHead sort={sort} k="owed" className="px-3 py-2 text-right">Fees owed</SortHead>
                <th className="px-3 py-2">Library</th>
                <th className="px-3 py-2">Fee account</th>
                <SortHead sort={sort} k="state" className="px-3 py-2">SLC</SortHead>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sort.rows.map((r) => (
                <tr key={r.enrollmentId}>
                  <td className="px-3 py-2">
                    <p className="font-medium">{r.fullName}</p>
                    <p className="text-xs text-muted-foreground">{r.fatherName ? `${r.fatherName} · ` : ''}GR {r.grNo}</p>
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {r.className ? <RichText text={classLabelText(r.className, r.sectionName)} ordinal /> : '—'}
                    {r.sessionName ? <span className="text-muted-foreground"> · {r.sessionName}</span> : null}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {r.enrollmentStatus === 'transferred' ? 'Transferred' : r.enrollmentStatus === 'passed_out' ? 'Passed out' : 'Left school'}{r.leftOn ? ` · ${day(r.leftOn)}` : ''}
                    {r.reason && <p className="text-muted-foreground">{r.reason}</p>}
                  </td>
                  <td className={cn('px-3 py-2 text-right font-medium', r.owed > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600')}>
                    {r.owed > 0 ? rupees(r.owed) : 'Nothing'}
                    {r.openChallans > 0 && <p className="text-xs font-normal text-muted-foreground">{r.openChallans} challan(s){r.oldDues > 0 ? ` + old dues ${rupees(r.oldDues)}` : ''}</p>}
                  </td>
                  <td className={cn('px-3 py-2 text-xs', !r.library.clear && 'text-red-600 dark:text-red-400')}>{libraryText(r.library)}</td>
                  <td className="px-3 py-2 text-xs">{r.feeAccount.closed ? <>Closed<p className="text-muted-foreground">{day(r.feeAccount.closedAt)}</p></> : 'Open'}</td>
                  <td className="px-3 py-2 text-xs">
                    <span className={cn('rounded-full px-2 py-0.5 font-medium', TONE[r.state])}>{STATE_LABEL[r.state]}</span>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{r.certificate === 'character' ? 'Character certificate (passed out)' : 'School leaving certificate'}</p>
                    {r.slc && <p className="mt-0.5 text-muted-foreground">{day(r.slc.issuedOn)} · {r.slc.code}</p>}
                    {r.state === 'blocked' && <p className="mt-0.5 text-muted-foreground">{r.reasons.join('; ')}</p>}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <div className="flex justify-end gap-1">
                      {r.state === 'ready' && canIssue && (templateFor(r) ? (
                        <Link to={issueLink(r)} className="inline-flex h-6 items-center rounded-md bg-primary px-2 text-xs font-medium text-primary-foreground hover:bg-primary/90">
                          <FileBadge className="mr-1 size-3.5" />{r.certificate === 'character' ? 'Issue character certificate' : 'Issue SLC'}
                        </Link>
                      ) : (
                        <Link to={`/portal/cards?campus=${campusId}`} className="text-[11px] text-primary underline" title="Cards & certificates → Templates: ready-made certificate → Use this">Make the {certName(r)} design first</Link>
                      ))}
                      <Button type="button" size="xs" variant="outline" onClick={() => onOpen(r.id)}>Open</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {printer.portal}
    </div>
  )
}
