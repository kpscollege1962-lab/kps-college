import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { answerOnPaperService } from '../services/examContent.service'

// Paper making → "Answer on the question paper" (step 74): the exam office ticks the classes whose
// students write in the question paper itself (Nursery, KG, 1st …), a whole class or single
// subjects. Oral papers have nothing to write on and are not listed.
export default function AnswerOnPaperDialog({ campusId, exam, groups, onClose, onSaved }) {
  const classes = useMemo(() => groups.map((g) => ({ ...g, papers: g.papers.filter((p) => p.mode !== 'oral') })).filter((g) => g.papers.length), [groups])
  const [on, setOn] = useState(() => new Set(classes.flatMap((g) => g.papers.filter((p) => p.answerOnPaper).map((p) => p.paperId))))
  const [saving, setSaving] = useState(false)
  const set = (ids, value) => setOn((s) => {
    const next = new Set(s)
    for (const id of ids) if (value) next.add(id); else next.delete(id)
    return next
  })
  const changed = classes.flatMap((g) => g.papers).filter((p) => p.answerOnPaper !== on.has(p.paperId))
  const save = async () => {
    setSaving(true)
    const r = await answerOnPaperService(campusId, exam.id, changed.map((p) => ({ paperId: p.paperId, on: on.has(p.paperId) })))
    setSaving(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Saved')
    onSaved()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Answer on the question paper</DialogTitle>
          <DialogDescription>Tick the classes whose students write their answers in the question paper itself. Every printed copy gets its own serial number, which is used in place of the answer sheet number.</DialogDescription>
        </DialogHeader>
        <div className="divide-y divide-border rounded-xl border border-border">
          {classes.map((g) => {
            const ids = g.papers.map((p) => p.paperId)
            const n = ids.filter((id) => on.has(id)).length
            return (
              <div key={g.id} className="flex flex-wrap items-start gap-x-4 gap-y-1.5 px-3 py-2.5">
                <label className="flex w-32 items-center gap-2 font-medium">
                  <Checkbox checked={n === ids.length} indeterminate={n > 0 && n < ids.length} onCheckedChange={(v) => set(ids, Boolean(v))} />
                  <RichText text={classNameText(g.name)} ordinal />
                  {n > 0 && n < ids.length && <span className="text-xs font-normal text-muted-foreground">{n} of {ids.length}</span>}
                </label>
                <div className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1.5">
                  {g.papers.map((p) => (
                    <label key={p.paperId} className="flex items-center gap-1.5 text-sm">
                      <Checkbox checked={on.has(p.paperId)} onCheckedChange={(v) => set([p.paperId], Boolean(v))} />
                      {p.subject}
                    </label>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
        <DialogFooter className="items-center">
          <span className="mr-auto text-xs text-muted-foreground">{on.size} paper(s) answered on the paper</span>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="button" onClick={save} disabled={saving || !changed.length}>{saving ? 'Saving…' : 'Save'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
