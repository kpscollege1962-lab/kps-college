import { useState } from 'react'
import { toast } from 'sonner'
import { Printer, UserCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { meritListService, decisionService } from '../services/entryTests.service'
import { DECISION, RESULT, ordinal } from '../utils/entryFormat'
import AdmitDialog from './AdmitDialog'
import { MeritListPrint } from './EntryPrint'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'

// Merit list per class (passed by position, then failed, absent) and the admission decisions:
// Admit (creates the student), Waiting list, Not admitted. Admitting someone who failed needs a
// note first (e.g. "on the principal's approval").
export default function MeritTab({ campusId, test, reload, can, printer, branding }) {
  const q = useFeeQuery(`${campusId}|merit|${test.id}`, () => meritListService(campusId, test.id, {}))
  const [admitting, setAdmitting] = useState(null)
  const [deciding, setDeciding] = useState(null) // { applicant, decision }
  const canAdmit = can('admit', 'EntryTestApplicant')
  const declared = test.status === 'declared'
  const done = () => { q.reload(); reload() }

  return (
    <div className="space-y-3">
      {!declared && <Alert><AlertDescription>This is a preview. Admissions open once the result is declared.</AlertDescription></Alert>}
      <div className="flex justify-end">
        <Button type="button" size="sm" variant="outline" disabled={!q.data?.classes?.length}
          onClick={() => printer.print(<MeritListPrint test={test} classes={q.data.classes} titleUrl={branding.titleUrl} />, 'landscape')}>
          <Printer className="mr-1 size-3.5" />Print merit lists
        </Button>
      </div>
      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !q.data.classes.length && <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">No applicants yet.</div>}
      {q.data?.classes.map((k) => (
        <div key={k.classInfo.id} className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="flex flex-wrap items-baseline gap-x-4 border-b border-border px-4 py-2">
            <p className="font-semibold"><RichText text={classNameText(k.classInfo.name)} ordinal /> class</p>
            <p className="text-xs text-muted-foreground">
              {k.summary.applicants} applicants · appeared {k.summary.appeared} · passed {k.summary.passed} · failed {k.summary.failed} · admitted {k.summary.admitted}
            </p>
          </div>
          <div className="overflow-x-auto">
            <MeritTable k={k} canAdmit={canAdmit} declared={declared} onAdmit={setAdmitting} onDecide={setDeciding} />
          </div>
        </div>
      ))}
      <AdmitDialog target={admitting} campusId={campusId} test={test} onClose={() => setAdmitting(null)} onDone={done} />
      <DecisionDialog target={deciding} onClose={() => setDeciding(null)}
        onSave={async (note) => {
          const r = await decisionService(campusId, test.id, deciding.applicant.id, { decision: deciding.decision, note })
          if (!r.success) { toast.error(r.message); return false }
          toast.success('Decision saved')
          done()
          return true
        }} />
    </div>
  )
}


// one class's merit list; every heading sorts (merit order until one is clicked)
function MeritTable({ k, canAdmit, declared, onAdmit, onDecide }) {
  const sort = useTableSort(k.rows, {
    pos: (r) => r.position, roll: (r) => r.rollNo ?? r.formNo, name: (r) => r.fullName,
    ...Object.fromEntries(k.papers.map((p) => [`p${p.id}`, (r) => (r.result === 'absent' ? null : r.subjects.find((x) => x.paperId === p.id)?.marks)])),
    total: (r) => (r.result === 'absent' ? null : r.obtained), pct: (r) => (r.percent === null || r.percent === undefined ? null : Number(r.percent)),
    result: (r) => RESULT[r.result]?.label, decision: (r) => DECISION[r.decision]?.label,
  })
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-border text-left text-xs text-muted-foreground">
          {[['pos', 'Merit'], ['roll', 'Roll'], ['name', 'Applicant'], ...k.papers.map((p) => [`p${p.id}`, `${p.subject} /${p.totalMarks}`]), ['total', 'Total'], ['pct', '%'], ['result', 'Result'], ['decision', 'Decision'], ['', '']].map(([key, h], i) => <SortHead key={i} sort={sort} k={key} className="px-3 py-2 font-medium">{h}</SortHead>)}
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {sort.rows.map((r) => (
          <tr key={r.id} className={cn(r.decision === 'admitted' && 'bg-emerald-50/60 dark:bg-emerald-950/20')}>
            <td className="px-3 py-1.5 font-semibold">{r.position ? ordinal(r.position) : '—'}</td>
            <td className="px-3 py-1.5 font-mono text-xs">{r.rollNo ?? r.formNo}</td>
            <td className="px-3 py-1.5"><p className="font-medium">{r.fullName}</p><p className="text-xs text-muted-foreground">{r.fatherName}</p></td>
            {r.subjects.map((s) => (
              <td key={s.paperId} className={cn('px-3 py-1.5', s.passed === false && 'font-semibold text-red-600 dark:text-red-400')}>{r.result === 'absent' ? '' : s.marks ?? '…'}</td>
            ))}
            <td className="whitespace-nowrap px-3 py-1.5">{r.result === 'absent' ? '' : `${r.obtained}/${r.max}`}</td>
            <td className="px-3 py-1.5">{r.percent ?? ''}</td>
            <td className={cn('px-3 py-1.5 font-medium', RESULT[r.result].className)}>{RESULT[r.result].label}</td>
            <td className={cn('px-3 py-1.5 text-xs', DECISION[r.decision].className)}>
              {DECISION[r.decision].label}{r.admittedGrNo ? ` · GR ${r.admittedGrNo}` : ''}
              {r.decisionNote && <span className="block text-[11px] text-muted-foreground">{r.decisionNote}</span>}
            </td>
            <td className="px-3 py-1.5">
              {canAdmit && r.decision !== 'admitted' && (
                <div className="flex flex-wrap gap-1">
                  <Button type="button" size="xs" disabled={!declared || (r.result !== 'pass' && !r.decisionNote)}
                    title={!declared ? 'Declare the result first' : r.result !== 'pass' && !r.decisionNote ? 'Did not pass: write a note first (Waiting list / Note)' : ''}
                    onClick={() => onAdmit(r)}>
                    <UserCheck className="mr-1 size-3.5" />Admit
                  </Button>
                  <Button type="button" size="xs" variant="outline" onClick={() => onDecide({ applicant: r, decision: 'waiting' })}>Waiting</Button>
                  <Button type="button" size="xs" variant="ghost" onClick={() => onDecide({ applicant: r, decision: 'rejected' })}>Not admitted</Button>
                </div>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function DecisionDialog({ target, onClose, onSave }) {
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  if (!target) return null
  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{target.decision === 'waiting' ? 'Put on the waiting list' : 'Not admitted'} · {target.applicant.fullName}</DialogTitle>
          <DialogDescription>An optional note. A note also allows admitting an applicant who did not pass (e.g. “on the principal&apos;s approval”).</DialogDescription>
        </DialogHeader>
        <Input value={note} maxLength={255} autoFocus onChange={(e) => setNote(e.target.value)} placeholder="Note" />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="button" disabled={saving} onClick={async () => { setSaving(true); const ok = await onSave(note.trim() || null); setSaving(false); if (ok) { setNote(''); onClose() } }}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
