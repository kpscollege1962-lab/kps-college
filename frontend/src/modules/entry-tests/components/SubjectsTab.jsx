import { useState } from 'react'
import { toast } from 'sonner'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { listSubjectsService } from '@/modules/subjects/services/subjects.service'
import { saveEntryClassPapersService } from '../services/entryTests.service'

// The subjects tested for each class (total and pass marks). Empty pass marks = the test's pass %.
// "Use for all classes" copies one class's subjects to every class that has none.
export default function SubjectsTab({ campusId, test, reload, can }) {
  const canEdit = can('update', 'EntryTest') && test.status !== 'declared'
  const subjectsQ = useFeeQuery('exam-subjects', () => listSubjectsService({ usableFor: 'exam', limit: 100 }))
  const subjects = subjectsQ.data?.data ?? []
  const [copying, setCopying] = useState(false)

  const copyToAll = async (from) => {
    setCopying(true)
    let n = 0
    for (const c of test.classes.filter((x) => x.id !== from.id && !x.papers.length)) {
      const r = await saveEntryClassPapersService(campusId, test.id, c.id, from.papers.map((p) => ({ subjectId: p.subjectId, totalMarks: p.totalMarks, passMarks: p.passMarks })))
      if (r.success) n += 1
    }
    setCopying(false)
    toast.success(`Copied to ${n} class(es)`)
    reload()
  }

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {test.classes.map((c) => (
        <ClassSubjects key={`${c.id}-${c.papers.map((p) => `${p.subjectId}:${p.totalMarks}:${p.passMarks}`).join(',')}`}
          campusId={campusId} test={test} cls={c} subjects={subjects} canEdit={canEdit} onSaved={reload}
          onCopy={() => copyToAll(c)} copying={copying} />
      ))}
    </div>
  )
}

function ClassSubjects({ campusId, test, cls, subjects, canEdit, onSaved, onCopy, copying }) {
  const [rows, setRows] = useState(() => cls.papers.map((p) => ({ subjectId: String(p.subjectId), totalMarks: String(p.totalMarks), passMarks: p.passMarks === null ? '' : String(p.passMarks) })))
  const [saving, setSaving] = useState(false)
  const used = new Set(rows.map((r) => r.subjectId))
  const dirty = JSON.stringify(rows) !== JSON.stringify(cls.papers.map((p) => ({ subjectId: String(p.subjectId), totalMarks: String(p.totalMarks), passMarks: p.passMarks === null ? '' : String(p.passMarks) })))
  const invalid = rows.some((r) => !r.subjectId || !(Number(r.totalMarks) > 0) || (r.passMarks !== '' && Number(r.passMarks) > Number(r.totalMarks)))
  const setRow = (i, p) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)))
  const save = async () => {
    setSaving(true)
    const result = await saveEntryClassPapersService(campusId, test.id, cls.id, rows.map((r) => ({
      subjectId: Number(r.subjectId), totalMarks: Number(r.totalMarks), passMarks: r.passMarks === '' ? null : Number(r.passMarks),
    })))
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success('Subjects saved')
    onSaved()
  }
  return (
    <div className="space-y-2 rounded-2xl border border-border bg-card p-3">
      <div className="flex items-center gap-2">
        <p className="font-semibold"><RichText text={classNameText(cls.name)} ordinal /> class</p>
        <span className="text-xs text-muted-foreground">{cls.applicants} applicant(s)</span>
        {canEdit && cls.papers.length > 0 && !dirty && (
          <Button type="button" size="xs" variant="ghost" className="ml-auto" disabled={copying} onClick={onCopy}>Use for classes without subjects</Button>
        )}
      </div>
      {rows.length === 0 && <p className="text-sm text-muted-foreground">No subjects: this class has no entry test.</p>}
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-2">
          <Select value={r.subjectId} disabled={!canEdit} onValueChange={(v) => setRow(i, { subjectId: v })}>
            <SelectTrigger className="h-8 flex-1"><SelectValue>{(v) => subjects.find((s) => String(s.id) === v)?.name ?? 'Subject'}</SelectValue></SelectTrigger>
            <SelectContent>{subjects.filter((s) => String(s.id) === r.subjectId || !used.has(String(s.id))).map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
          </Select>
          <Input className="h-8 w-20" type="number" min="1" disabled={!canEdit} value={r.totalMarks} title="Total marks" onChange={(e) => setRow(i, { totalMarks: e.target.value })} />
          <Input className="h-8 w-24" type="number" min="0" disabled={!canEdit} value={r.passMarks} title="Pass marks"
            placeholder={Number(r.totalMarks) > 0 ? `pass ${Math.ceil((Number(r.totalMarks) * test.passPercent) / 100)}` : 'pass'}
            onChange={(e) => setRow(i, { passMarks: e.target.value })} />
          {canEdit && <Button type="button" size="icon-sm" variant="ghost" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}><Trash2 className="size-3.5" /></Button>}
        </div>
      ))}
      {canEdit && (
        <div className="flex gap-2">
          <Button type="button" size="xs" variant="outline" onClick={() => setRows((rs) => [...rs, { subjectId: '', totalMarks: rs[rs.length - 1]?.totalMarks ?? '50', passMarks: '' }])}><Plus className="mr-1 size-3.5" />Subject</Button>
          <Button type="button" size="xs" className="ml-auto" disabled={saving || !dirty || invalid} onClick={save}>{saving ? 'Saving…' : 'Save'}</Button>
        </div>
      )}
    </div>
  )
}
