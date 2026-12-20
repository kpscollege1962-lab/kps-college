import { useState } from 'react'
import { toast } from 'sonner'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { addPaperMakersService, paperMakersService, removePaperMakerService } from '../services/examExtras.service'
import { FieldLabel } from './Bits'

// Paper making is the exam office's (step 38). The office opens it to chosen teachers: for every
// exam, or only this exam. A teacher with access makes papers of the subjects they teach.
export default function PaperMakersDialog({ campusId, exam, onClose }) {
  const q = useFeeQuery(`${campusId}|paper-makers`, () => paperMakersService(campusId))
  const [picked, setPicked] = useState(() => new Set())
  const [scope, setScope] = useState(exam ? 'exam' : 'all')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const makers = q.data?.makers ?? []
  const withAll = new Set(makers.filter((m) => !m.examId).map((m) => m.staffId))
  const teachers = (q.data?.teachers ?? []).filter((t) => !withAll.has(t.id) && String(t.name).toLowerCase().includes(search.trim().toLowerCase()))
  const toggle = (id) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  const add = async () => {
    setBusy(true)
    const r = await addPaperMakersService(campusId, { staffIds: [...picked], ...(scope === 'exam' && exam ? { examId: exam.id } : {}) })
    setBusy(false)
    if (!r.success) return toast.error(r.message)
    toast.success('Paper making opened'); setPicked(new Set()); q.reload()
  }
  const remove = async (m) => {
    const r = await removePaperMakerService(campusId, m.id)
    if (!r.success) return toast.error(r.message)
    toast.success('Closed'); q.reload()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Teachers who make papers</DialogTitle>
          <DialogDescription>Paper making is for the exam office. Open it to teachers here; they make papers only for the subjects they teach.</DialogDescription>
        </DialogHeader>
        {q.loading && <Skeleton className="h-32 w-full" />}
        {q.data && (
          <div className="space-y-3">
            <div>
              <FieldLabel>Open now</FieldLabel>
              {!makers.length && <p className="text-sm text-muted-foreground">No teacher yet.</p>}
              <div className="mt-1 flex flex-wrap gap-1.5">
                {makers.map((m) => (
                  <span key={m.id} className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs">
                    {m.name} · {m.examId ? m.examName : 'every exam'}
                    <button type="button" title="Close paper making for this teacher" className="text-muted-foreground hover:text-foreground" onClick={() => remove(m)}><X className="size-3" /></button>
                  </span>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Open it to</FieldLabel>
              <Input className="h-8" placeholder="Search teachers" value={search} onChange={(e) => setSearch(e.target.value)} />
              <div className="max-h-56 space-y-0.5 overflow-y-auto rounded-lg border border-border p-1.5">
                {teachers.map((t) => (
                  <label key={t.id} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-muted">
                    <Checkbox checked={picked.has(t.id)} onCheckedChange={() => toggle(t.id)} />{t.name}
                  </label>
                ))}
                {!teachers.length && <p className="p-2 text-xs text-muted-foreground">No teacher to add.</p>}
              </div>
              <Select value={scope} onValueChange={setScope}>
                <SelectTrigger className="h-8 w-full"><SelectValue>{() => (scope === 'exam' && exam ? `Only for ${exam.name}` : 'For every exam')}</SelectValue></SelectTrigger>
                <SelectContent>
                  {exam && <SelectItem value="exam">Only for {exam.name}</SelectItem>}
                  <SelectItem value="all">For every exam</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Close</Button>
          <Button type="button" disabled={busy || !picked.size} onClick={add}>Open to {picked.size || ''} teacher{picked.size === 1 ? '' : 's'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
