import { useState } from 'react'
import { toast } from 'sonner'
import { Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { splitSubjectService } from '../services/subjects.service'

let nextKey = 0
const blank = () => ({ key: ++nextKey, name: '', initials: '' })

// Subjects → Split for exams: English Textbook -> English Grammar + English Oral. Each part is an
// "Exams only" paper; in every class the teacher of the subject enters its marks. A part typed
// with the name of an existing subject (not taught in the timetable) is linked instead of added.
export default function SplitSubjectDialog({ subject, open, onOpenChange, onDone }) {
  const existing = subject?.parts ?? []
  const [rows, setRows] = useState(() => [blank(), ...(existing.length ? [] : [blank()])])
  // a subject already split usually stopped being a paper itself: keep what it is now
  const [keepParent, setKeepParent] = useState(subject?.used_for !== 'timetable')
  const [saving, setSaving] = useState(false)

  const filled = rows.filter((r) => r.name.trim())
  const setRow = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  const save = async () => {
    if (!filled.length) { toast.error('Type at least one part'); return }
    setSaving(true)
    const r = await splitSubjectService(subject.id, {
      parts: filled.map((x) => ({ name: x.name.trim(), name_initials: x.initials.trim() || null })),
      keepParent,
    })
    setSaving(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(`${subject.name} split for exams`)
    onDone?.()
    onOpenChange(false)
  }

  if (!subject) return null
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Split {subject.name} for exams</DialogTitle>
          <DialogDescription>
            Each part becomes its own exam paper. In every class the {subject.name} teacher enters its marks.
          </DialogDescription>
        </DialogHeader>

        {existing.length > 0 && (
          <p className="text-sm text-muted-foreground">Already split into: <span className="text-foreground">{existing.map((p) => p.name).join(', ')}</span></p>
        )}

        <div className="space-y-2">
          <div className="grid grid-cols-[1fr_6rem_2rem] gap-2 text-xs text-muted-foreground">
            <span>Paper name</span><span>Initials</span><span />
          </div>
          {rows.map((r, i) => (
            <div key={r.key} className="grid grid-cols-[1fr_6rem_2rem] items-center gap-2">
              <Input value={r.name} maxLength={100} disabled={saving} autoFocus={i === 0}
                placeholder={i === 0 ? `e.g. ${subject.name.split(' ')[0]} Grammar` : `e.g. ${subject.name.split(' ')[0]} Oral`}
                onChange={(e) => setRow(r.key, { name: e.target.value })} />
              <Input value={r.initials} maxLength={20} disabled={saving} placeholder="optional"
                onChange={(e) => setRow(r.key, { initials: e.target.value })} />
              <Button type="button" size="icon-sm" variant="ghost" disabled={saving || rows.length === 1}
                aria-label="Remove this part" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
                <X className="size-3.5" />
              </Button>
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" disabled={saving || rows.length >= 10} onClick={() => setRows((rs) => [...rs, blank()])}>
            <Plus className="mr-1 size-3.5" />Another part
          </Button>
        </div>

        <label className="flex items-start gap-2 rounded-xl border border-border p-3 text-sm">
          <Checkbox checked={keepParent} onCheckedChange={(v) => setKeepParent(Boolean(v))} disabled={saving} className="mt-0.5" />
          <span>
            <span className="font-medium">{subject.name} stays an exam paper too</span>
            <span className="block text-xs text-muted-foreground">
              Untick when the parts replace it on the date sheet: it then stays in the timetable only.
            </span>
          </span>
        </label>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button type="button" onClick={save} disabled={saving || !filled.length}>{saving ? 'Saving…' : `Split into ${filled.length || ''} paper${filled.length === 1 ? '' : 's'}`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
