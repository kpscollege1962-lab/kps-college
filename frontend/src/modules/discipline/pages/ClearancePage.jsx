import { useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { Search } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'
import { fmtDay, fmtWhen } from '../utils/discipline'
import RecordsList from '../components/RecordsList'
import { clearancesService, clearanceStatusService, closeClearanceService, reopenClearanceService } from '../services/discipline.service'

const VIEWS = [['waiting', 'Left, account open'], ['closed', 'Closed accounts'], ['reopened', 'Reopened']]

// Discipline clearance: a student who left gets the school leaving certificate (SLC) only after the
// Chief Proctor closes their discipline account (and the fee account + library are clear).
// URL: view, q.
export default function ClearancePage() {
  const { campusId } = useOutletContext()
  const ability = useAbility(AbilityContext)
  const canClose = ability.can('create', 'DisciplineClearance')
  const canReopen = ability.can('reopen', 'DisciplineClearance')
  const [params, setParams] = useSearchParams()
  const view = VIEWS.some(([v]) => v === params.get('view')) ? params.get('view') : 'waiting'
  const search = params.get('q') || ''
  const [text, setText] = useState(search)
  const [closing, setClosing] = useState(null)
  const [reopening, setReopening] = useState(null)
  const set = (patch) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k) }
    setParams(next, { replace: true })
  }
  const query = { view, ...(search ? { q: search } : {}) }
  const q = useFeeQuery(`${campusId}|discipline-clearance|${JSON.stringify(query)}`, () => clearancesService(campusId, query))
  const rows = q.data ?? []
  const nameOf = (r) => (view === 'waiting' ? r.fullName : r.student?.fullName)
  const sort = useTableSort(rows, {
    name: nameOf, gr: (r) => (view === 'waiting' ? r.grNo : r.student?.grNo), cls: (r) => `${r.className ?? ''} ${r.sectionName ?? ''}`,
    left: (r) => r.leftOn, records: (r) => r.records ?? r.recordsCount, when: (r) => r.closedAt ?? r.reopenedAt,
  })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1">
          {VIEWS.map(([v, l]) => <Button key={v} type="button" size="xs" variant={view === v ? 'default' : 'outline'} onClick={() => set({ view: v === 'waiting' ? null : v })}>{l}</Button>)}
        </div>
        <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); set({ q: text.trim() }) }}>
          <Input className="h-8 w-56" value={text} onChange={(e) => setText(e.target.value)} placeholder="Student name or GR No." />
          <Button type="submit" size="icon-sm" variant="ghost" aria-label="Search"><Search className="size-3.5" /></Button>
        </form>
      </div>
      {view === 'waiting' && <p className="text-xs text-muted-foreground">Students marked Left school / Transferred / Passed out here whose discipline account is still open. No leaving certificate until it is closed.</p>}
      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !rows.length && <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">Nobody here.</div>}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <SortHead sort={sort} k="name" className="px-3 py-2 font-medium">Student</SortHead>
                <SortHead sort={sort} k="gr" className="px-3 py-2 font-medium">GR No.</SortHead>
                <SortHead sort={sort} k="cls" className="px-3 py-2 font-medium">Class</SortHead>
                <SortHead sort={sort} k="left" className="px-3 py-2 font-medium">Left on</SortHead>
                <SortHead sort={sort} k="records" className="px-3 py-2 font-medium">Records</SortHead>
                {view !== 'waiting' && <SortHead sort={sort} k="when" className="px-3 py-2 font-medium">{view === 'closed' ? 'Closed' : 'Reopened'}</SortHead>}
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sort.rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2">
                    <Link className="font-medium hover:underline" to={`/portal/students/${view === 'waiting' ? r.id : r.student?.id}/discipline`}>{nameOf(r)}</Link>
                    {(view === 'waiting' ? r.fatherName : r.student?.fatherName) && <p className="text-[11px] text-muted-foreground">s/o {view === 'waiting' ? r.fatherName : r.student?.fatherName}</p>}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">{view === 'waiting' ? r.grNo : r.student?.grNo}</td>
                  <td className="whitespace-nowrap px-3 py-2"><RichText text={classLabelText(r.className, r.sectionName)} ordinal />{r.sessionName ? <span className="text-xs text-muted-foreground"> · {r.sessionName}</span> : null}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs">{fmtDay(r.leftOn)}{r.reason ? <p className="text-[11px] text-muted-foreground">{r.reason}</p> : null}</td>
                  <td className="px-3 py-2 text-xs">{(r.records ?? r.recordsCount) || 'None'}</td>
                  {view !== 'waiting' && (
                    <td className="px-3 py-2 text-xs">
                      {view === 'closed' ? <>{fmtWhen(r.closedAt)} · {r.closedByName}{r.note ? <p className="text-[11px] text-muted-foreground">{r.note}</p> : null}</>
                        : <>{fmtWhen(r.reopenedAt)} · {r.reopenedByName}<p className="text-[11px] text-muted-foreground">{r.reopenReason}</p></>}
                    </td>
                  )}
                  <td className="px-3 py-2 text-right">
                    {view === 'waiting' && canClose && <Button type="button" size="xs" onClick={() => setClosing(r)}>Close account</Button>}
                    {view === 'closed' && canReopen && <Button type="button" size="xs" variant="outline" onClick={() => setReopening(r)}>Reopen</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {closing && <CloseDialog campusId={campusId} student={closing} onClose={() => setClosing(null)} onDone={() => { setClosing(null); q.reload() }} />}
      {reopening && <ReopenDialog campusId={campusId} clearance={reopening} onClose={() => setReopening(null)} onDone={() => { setReopening(null); q.reload() }} />}
    </div>
  )
}

function CloseDialog({ campusId, student, onClose, onDone }) {
  const s = useFeeQuery(`${campusId}|discipline-status|${student.id}`, () => clearanceStatusService(campusId, student.id))
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const close = async () => {
    setBusy(true)
    const res = await closeClearanceService(campusId, student.id, { note: note.trim() || null })
    setBusy(false)
    if (!res.success) { toast.error(res.message); return }
    toast.success('Discipline account closed: the SLC is no longer held back by discipline')
    onDone()
  }
  const records = s.data?.records ?? []
  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Close the discipline account: {student.fullName}</DialogTitle>
          <DialogDescription>GR {student.grNo}. Closing it lets the office issue the leaving certificate (when the fees and library are clear too). Check the student’s records first.</DialogDescription>
        </DialogHeader>
        {s.loading && <Skeleton className="h-24 w-full rounded-xl" />}
        {s.error && <Alert variant="destructive"><AlertDescription>{s.error}</AlertDescription></Alert>}
        {s.data && (
          <div className="space-y-2">
            <p className="text-sm font-medium">{records.length ? `${records.length} disciplinary record(s)` : 'No disciplinary records.'}</p>
            {records.length > 0 && <RecordsList records={records} />}
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <Label>Note <span className="font-normal text-muted-foreground">(optional, printed nowhere)</span></Label>
          <Textarea rows={2} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Conduct good; no case pending" />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="button" onClick={close} disabled={busy || !s.data}>{busy ? 'Closing…' : 'Close the account'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ReopenDialog({ campusId, clearance, onClose, onDone }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const reopen = async () => {
    setBusy(true)
    const res = await reopenClearanceService(campusId, clearance.id, { reason: reason.trim() })
    setBusy(false)
    if (!res.success) { toast.error(res.message); return }
    toast.success('Discipline account reopened')
    onDone()
  }
  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reopen the discipline account?</DialogTitle>
          <DialogDescription>{clearance.student?.fullName}: no new leaving certificate until it is closed again. The closing stays on record.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label>Why</Label>
          <Textarea rows={2} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="button" onClick={reopen} disabled={busy || !reason.trim()}>{busy ? 'Saving…' : 'Reopen'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
