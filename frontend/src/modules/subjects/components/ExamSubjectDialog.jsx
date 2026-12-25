import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { listSubjectsService, updateExamSubjectService } from '../services/subjects.service'

// Edit an exam-only subject (Subjects page → "Exam only"): its name and "Paper of" a taught
// subject (that subject's timetable teacher of each section enters the marks). The new name shows
// everywhere the paper is: date sheets, award lists, results and DMCs.
// Mounted per subject (key = its id), so the form starts from that subject.
const NONE = 'none'

export default function ExamSubjectDialog({ subject, onClose, onSaved }) {
  const [name, setName] = useState(subject.name)
  const [parentId, setParentId] = useState(subject.parent ? String(subject.parent.id) : NONE)
  const [taught, setTaught] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  // "Paper of" = a subject taught in the timetable and set in exams
  useEffect(() => {
    let live = true
    listSubjectsService({ usedFor: 'both', limit: 100 }).then((r) => {
      if (live && r.success) setTaught(r.data.data.filter((s) => !s.parent_subject_id))
    })
    return () => { live = false }
  }, [])

  const parentName = (v) => (v === NONE ? 'None: the date sheet names who enters the marks' : taught.find((s) => String(s.id) === v)?.name ?? subject.parent?.name ?? 'Subject')

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    const r = await updateExamSubjectService(subject.id, { name: name.trim(), parentId: parentId === NONE ? null : Number(parentId) })
    setSaving(false)
    if (!r.success) { setError(r.message); return }
    toast.success('Exam subject saved')
    onSaved?.()
    onClose()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Edit exam subject</DialogTitle>
            <DialogDescription>Never in the timetable. A new name shows on every date sheet, award list and DMC of this paper.</DialogDescription>
          </DialogHeader>
          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
          <div className="space-y-1.5">
            <Label htmlFor="exam-subject-name">Name</Label>
            <Input id="exam-subject-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} autoFocus />
          </div>
          <div className="space-y-1.5">
            <Label>Paper of</Label>
            <Select value={parentId} onValueChange={setParentId}>
              <SelectTrigger className="w-full"><SelectValue>{(v) => parentName(v)}</SelectValue></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>None: the date sheet names who enters the marks</SelectItem>
                {taught.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {parentId === NONE
                ? 'Choose who enters the marks on the date sheet ("Marks: …").'
                : `The ${parentName(parentId)} teacher of each section enters the marks (unless the date sheet names someone else).`}
            </p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving || name.trim().length < 2}>{saving ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
