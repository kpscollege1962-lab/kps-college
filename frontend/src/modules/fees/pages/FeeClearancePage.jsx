import { useEffect, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { getFeeSettingsService, listClearancesService } from '../services/feeOffice.service'
import { longDate, rupees } from '../utils/feeFormat'
import StudentSearch from '../components/StudentSearch'
import ClearanceCard from '../components/ClearanceCard'
import LeaversReport from '../components/LeaversReport'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'

const VIEWS = [
  { id: 'waiting', label: 'Left, account open' },
  { id: 'closed', label: 'Closed accounts' },
  { id: 'reopened', label: 'Reopened' },
  { id: 'leavers', label: 'Students who left: SLC status' },
]
const LEAVER_STATES = ['all', 'blocked', 'ready', 'issued']
const day = (iso) => (iso ? longDate(String(iso).slice(0, 10)) : '')

// Fees → Clearance: the accounts office closes the fee account of a student who leaves (only when
// nothing is owed at any campus). No school leaving certificate without it. Lists: students marked
// Left / Transferred whose account is still open, closed accounts, reopened ones. URL: view, q,
// student (= student id, opens the student's clearance card).
export default function FeeClearancePage() {
  const { campusId, sessionId } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const view = VIEWS.some((v) => v.id === params.get('view')) ? params.get('view') : 'waiting'
  const studentId = Number(params.get('student')) || null
  const [text, setText] = useState(params.get('q') ?? '')
  const [q, setQ] = useState(params.get('q') ?? '')
  const [stamp, setStamp] = useState(0)
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 300)
    return () => clearTimeout(id)
  }, [text])

  const set = (patch) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) { if (v == null || v === '') next.delete(k); else next.set(k, String(v)) }
    setParams(next)
  }
  const leavers = view === 'leavers'
  const list = useFeeQuery(leavers ? null : `${campusId}|clearances|${view}|${q}|${stamp}`, () => listClearancesService(campusId, { view, ...(q ? { q } : {}) }))
  const settings = useFeeQuery(`${campusId}|settings`, () => getFeeSettingsService(campusId))
  const campusName = settings.data?.settings?.campus?.name
  const rows = list.data ?? []
  const sort = useTableSort(rows, {
    name: (r) => (r.student ?? r).fullName, cls: (r) => `${r.className ?? ''} ${r.sectionName ?? ''}`, left: (r) => r.leftOn,
    owed: (r) => r.owed, closed: (r) => r.closedAt, paid: (r) => r.paidTotal, reopened: (r) => r.reopenedAt,
  })

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="text-sm font-semibold">Fee clearance</p>
        <p className="mb-3 text-xs text-muted-foreground">
          When a student leaves, close the fee account here or on Collect fee. It can be closed only when nothing is owed
          at any campus. A school leaving certificate is issued only for a closed account; a closed account gets no new challans.
        </p>
        <StudentSearch campusId={campusId} sessionId={sessionId} compact onPick={(s) => set({ student: s.student.id })} />
      </div>

      {studentId && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">Selected student</p>
            <Button type="button" size="xs" variant="ghost" onClick={() => set({ student: null })}><X className="mr-1 size-3" />Close</Button>
          </div>
          <ClearanceCard key={studentId} campusId={campusId} studentId={studentId} campusName={campusName} emphasis onChanged={() => setStamp((n) => n + 1)} />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 rounded-lg bg-muted p-0.5">
          {VIEWS.map((v) => (
            <button key={v.id} type="button" onClick={() => set({ view: v.id === 'waiting' ? null : v.id, state: null, from: null, to: null })}
              className={cn('rounded-md px-3 py-1 text-sm', view === v.id ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
              {v.label}
            </button>
          ))}
        </div>
        <div className="relative w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={text} onChange={(e) => { setText(e.target.value); set({ q: e.target.value.trim() || null }) }} placeholder="Name or GR No" className="h-8 pl-8" />
        </div>
      </div>

      {leavers && (
        <LeaversReport campusId={campusId} campusName={campusName} q={q} stamp={stamp} set={set}
          state={LEAVER_STATES.includes(params.get('state')) ? params.get('state') : 'all'}
          from={params.get('from')} to={params.get('to')}
          onOpen={(id) => { set({ student: id }); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />
      )}
      {!leavers && list.error && <Alert variant="destructive"><AlertDescription>{list.error}</AlertDescription></Alert>}
      {leavers ? null : list.loading ? <Skeleton className="h-40 w-full rounded-2xl" /> : !rows.length ? (
        <p className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
          {view === 'waiting' ? 'No student who left is waiting for fee clearance.' : view === 'closed' ? 'No fee account has been closed yet.' : 'No account was reopened.'}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              {view === 'waiting' ? (
                <tr><SortHead sort={sort} k="name" className="px-3 py-2">Student</SortHead><SortHead sort={sort} k="cls" className="px-3 py-2">Class</SortHead><SortHead sort={sort} k="left" className="px-3 py-2">Left</SortHead><SortHead sort={sort} k="owed" className="px-3 py-2 text-right">Owed</SortHead><th className="px-3 py-2" /></tr>
              ) : (
                <tr><SortHead sort={sort} k="name" className="px-3 py-2">Student</SortHead><SortHead sort={sort} k="cls" className="px-3 py-2">Class</SortHead><SortHead sort={sort} k="closed" className="px-3 py-2">Closed</SortHead><SortHead sort={sort} k="paid" className="px-3 py-2 text-right">Paid</SortHead>{view === 'reopened' && <SortHead sort={sort} k="reopened" className="px-3 py-2">Reopened</SortHead>}<th className="px-3 py-2" /></tr>
              )}
            </thead>
            <tbody className="divide-y divide-border">
              {sort.rows.map((r) => {
                const st = view === 'waiting' ? r : r.student
                const id = view === 'waiting' ? r.id : r.student?.id
                return (
                  <tr key={view === 'waiting' ? r.enrollmentId : r.id} className={cn(studentId === id && 'bg-primary/5')}>
                    <td className="px-3 py-2">
                      <p className="font-medium">{st.fullName}</p>
                      <p className="text-xs text-muted-foreground">{st.fatherName ? `${st.fatherName} · ` : ''}GR {st.grNo}</p>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {r.className ? <RichText text={classLabelText(r.className, r.sectionName)} ordinal /> : '—'}
                      {r.sessionName ? <span className="text-muted-foreground"> · {r.sessionName}</span> : null}
                    </td>
                    {view === 'waiting' ? (
                      <>
                        <td className="px-3 py-2 text-xs">{r.enrollmentStatus === 'transferred' ? 'Transferred' : r.enrollmentStatus === 'passed_out' ? 'Passed out' : 'Left school'}{r.leftOn ? ` · ${day(r.leftOn)}` : ''}</td>
                        <td className={cn('px-3 py-2 text-right font-medium', r.owed > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600')}>{r.owed > 0 ? rupees(r.owed) : 'Nothing'}</td>
                      </>
                    ) : (
                      <>
                        <td className="px-3 py-2 text-xs">{day(r.closedAt)}{r.closedByName ? ` · ${r.closedByName}` : ''}{r.note ? <p className="text-muted-foreground">{r.note}</p> : null}</td>
                        <td className="px-3 py-2 text-right">{rupees(r.paidTotal)}</td>
                        {view === 'reopened' && <td className="px-3 py-2 text-xs">{day(r.reopenedAt)}{r.reopenedByName ? ` · ${r.reopenedByName}` : ''}<p className="text-muted-foreground">{r.reopenReason}</p></td>}
                      </>
                    )}
                    <td className="px-3 py-2 text-right">
                      <Button type="button" size="xs" variant="outline" onClick={() => set({ student: id })}>Open</Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
