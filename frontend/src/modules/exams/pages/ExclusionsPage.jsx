import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { toast } from 'sonner'
import { Plus, Undo2, UserMinus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText, classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { candidatesService } from '../services/exams.service'
import { addExclusionService, exclusionsService, removeExclusionService } from '../services/examExtras.service'
import { Empty, FieldLabel } from '../components/Bits'
import StudentPicker from '../components/StudentPicker'

const REASONS = ['Special needs student', 'Long medical leave', 'Admitted late', 'Class does not sit this exam', 'Exam taken separately']
const SCOPE = { class: 'Whole class', section: 'One section', student: 'Student' }

// Examination → Left out of the exam (step 38): special students, a section or a whole class that
// do not sit the scheduled exam. They get no roll number, admit card, seat, award list row or
// result. Changed any time until the result is published ("Bring back" undoes it).
export default function ExclusionsPage() {
  const { campusId, exam, canManage, reloadExam } = useOutletContext()
  const q = useFeeQuery(exam ? `${campusId}|exclusions|${exam.id}` : null, () => exclusionsService(campusId, exam.id))
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(null)
  if (!exam) return null
  const rows = q.data?.exclusions ?? []
  const canChange = canManage && q.data?.canChange

  const back = async (x) => {
    setBusy(x.id)
    const r = await removeExclusionService(campusId, exam.id, x.id)
    setBusy(null)
    if (!r.success) return toast.error(r.message)
    toast.success('Brought back into the exam')
    q.reload(); reloadExam()
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start gap-2">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Students, a section or a whole class that do not sit <b>{exam.name}</b>. They get no roll number, admit card, seat,
          award list row or result. You can bring them back any time until the result is published.
        </p>
        {canChange && <Button type="button" size="sm" className="ml-auto" onClick={() => setAdding(true)}><Plus className="mr-1 size-3.5" />Leave out</Button>}
      </div>
      {exam.status === 'published' && <Alert><AlertDescription>The result is published: unpublish it to change who sits the exam.</AlertDescription></Alert>}
      {q.loading && <Skeleton className="h-40 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !rows.length && <Empty>Everyone in the exam's classes sits this exam.</Empty>}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                {['Left out', 'Class', 'Students', 'Reason', 'By', ''].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((x) => (
                <tr key={x.id}>
                  <td className="px-3 py-2">
                    {x.student ? <><p className="font-medium">{x.student.fullName}</p><p className="text-xs text-muted-foreground">{x.student.fatherName}{x.student.grNo ? ` · GR ${x.student.grNo}` : ''}</p></> : <span className="font-medium">{SCOPE[x.scope]}</span>}
                  </td>
                  <td className="px-3 py-2"><RichText text={x.scope === 'class' ? classNameText(x.className) : classLabelText(x.className, x.sectionName)} ordinal /></td>
                  <td className="px-3 py-2">{x.students}</td>
                  <td className="px-3 py-2">{x.reason ?? <span className="text-muted-foreground">—</span>}</td>
                  <td className="px-3 py-2 text-xs"><RichText text={x.by ?? ''} /></td>
                  <td className="px-3 py-2 text-right">
                    {canChange && <Button type="button" size="sm" variant="outline" disabled={busy === x.id} onClick={() => back(x)}><Undo2 className="mr-1 size-3.5" />Bring back</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {adding && <AddDialog campusId={campusId} exam={exam} onClose={() => setAdding(false)} onDone={() => { setAdding(false); q.reload(); reloadExam() }} />}
    </div>
  )
}

function AddDialog({ campusId, exam, onClose, onDone }) {
  const [what, setWhat] = useState('students')
  const [classId, setClassId] = useState('')
  const [sectionId, setSectionId] = useState('all')
  const [picked, setPicked] = useState(new Set())
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const cands = useFeeQuery(`${campusId}|cands-ex|${exam.id}`, () => candidatesService(campusId, exam.id))
  const classes = (exam.classes ?? []).filter((c) => c.papers.length)
  const cls = classes.find((c) => String(c.id) === String(classId))

  const save = async () => {
    const body = what === 'students'
      ? { enrollmentIds: [...picked], reason }
      : { classGroupId: Number(classId), sectionId: sectionId === 'all' ? null : Number(sectionId), reason }
    setBusy(true)
    const r = await addExclusionService(campusId, exam.id, body)
    setBusy(false)
    if (!r.success) return toast.error(r.message)
    toast.success('Left out of the exam')
    onDone()
  }
  const ready = what === 'students' ? picked.size > 0 : Boolean(classId)

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><UserMinus className="size-4" />Leave out of {exam.name}</DialogTitle>
          <DialogDescription>They will not sit this exam: no roll number, admit card, seat or result.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex gap-1 rounded-lg bg-muted p-1 text-sm">
            {[['students', 'Students'], ['class', 'A class or section']].map(([v, l]) => (
              <button key={v} type="button" onClick={() => setWhat(v)}
                className={`flex-1 rounded-md px-3 py-1.5 ${what === v ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground'}`}>{l}</button>
            ))}
          </div>
          {what === 'students' ? (
            cands.loading ? <Skeleton className="h-48 w-full" /> : <StudentPicker candidates={cands.data?.candidates ?? []} picked={picked} onChange={setPicked} />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <FieldLabel>Class</FieldLabel>
                <Select value={String(classId)} onValueChange={(v) => { setClassId(v); setSectionId('all') }}>
                  <SelectTrigger className="h-9 w-full"><SelectValue>{(v) => (v ? <RichText text={classNameText(classes.find((c) => String(c.id) === v)?.name ?? '')} ordinal /> : 'Choose the class')}</SelectValue></SelectTrigger>
                  <SelectContent>{classes.map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <FieldLabel>Section</FieldLabel>
                <Select value={String(sectionId)} onValueChange={setSectionId} disabled={!cls}>
                  <SelectTrigger className="h-9 w-full"><SelectValue>{(v) => (v === 'all' ? 'The whole class' : cls?.sections.find((s) => String(s.id) === v)?.name ?? '')}</SelectValue></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">The whole class</SelectItem>
                    {(cls?.sections ?? []).map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <div className="space-y-1">
            <FieldLabel>Reason (optional)</FieldLabel>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} placeholder="e.g. Special needs student" />
            <div className="flex flex-wrap gap-1">
              {REASONS.map((r) => <button key={r} type="button" onClick={() => setReason(r)} className="rounded-full border border-border px-2 py-0.5 text-xs hover:bg-muted">{r}</button>)}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={busy || !ready} onClick={save}>Leave out</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
