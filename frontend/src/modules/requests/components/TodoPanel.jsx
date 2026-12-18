import { useState } from 'react'
import { toast } from 'sonner'
import { CalendarDays, Pencil, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { toLocalDateString } from '@/lib/dateUtils'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { todosService, createTodoService, updateTodoService, deleteTodoService } from '../services/requests.service'
import { fmtDay } from '../utils/requestFormat'

// My own to-do list (private to my account): add a task with an optional due date and note, tick it
// done. Grouped: overdue, today, upcoming, no date, done (last 30 days).
export default function TodoPanel() {
  const q = useFeeQuery('my-todos', () => todosService())
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(null)
  const today = toLocalDateString()
  const all = q.data?.todos ?? []
  const open = all.filter((t) => !t.done)
  const groups = [
    ['Overdue', open.filter((t) => t.dueDate && t.dueDate < today), 'text-red-600 dark:text-red-400'],
    ['Today', open.filter((t) => t.dueDate === today), 'text-primary'],
    ['Upcoming', open.filter((t) => t.dueDate && t.dueDate > today), ''],
    ['No date', open.filter((t) => !t.dueDate), ''],
    ['Done', all.filter((t) => t.done), 'text-muted-foreground'],
  ]

  const add = async (e) => {
    e.preventDefault()
    if (!title.trim()) return
    setBusy(true)
    const r = await createTodoService({ title: title.trim(), dueDate: due || null })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    setTitle('')
    setDue('')
    q.reload()
  }
  const patch = async (t, data) => {
    const r = await updateTodoService(t.id, data)
    if (!r.success) { toast.error(r.message); return false }
    q.reload()
    return true
  }
  const remove = async (t) => {
    const r = await deleteTodoService(t.id)
    if (!r.success) { toast.error(r.message); return }
    q.reload()
  }

  return (
    <div className="space-y-3">
      <form onSubmit={add} className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-3">
        <Input className="h-9 min-w-56 flex-1" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task, e.g. Sign the result cards of 9th" />
        <Input type="date" className="h-9 w-40" value={due} onChange={(e) => setDue(e.target.value)} title="Due date (optional)" />
        <Button type="submit" size="sm" disabled={busy || !title.trim()}><Plus className="mr-1 size-3.5" />Add task</Button>
      </form>
      <p className="text-[11px] text-muted-foreground">Only you see your tasks.</p>
      {q.loading && <Skeleton className="h-32 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !all.length && <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">Nothing to do yet. Add your first task above.</div>}
      {groups.filter(([, list]) => list.length).map(([label, list, tone]) => (
        <section key={label} className="space-y-1.5">
          <h3 className={cn('text-xs font-semibold uppercase tracking-wide', tone)}>{label} ({list.length})</h3>
          <div className="divide-y divide-border rounded-2xl border border-border bg-card">
            {list.map((t) => (
              <div key={t.id} className="flex items-start gap-3 px-3 py-2.5">
                <Checkbox className="mt-0.5" checked={t.done} onCheckedChange={(v) => patch(t, { done: Boolean(v) })} aria-label={t.done ? 'Mark not done' : 'Mark done'} />
                <div className="min-w-0 flex-1">
                  <p className={cn('text-sm', t.done && 'text-muted-foreground line-through')} dir="auto">{t.title}</p>
                  {t.note && <p className="whitespace-pre-line text-xs text-muted-foreground" dir="auto">{t.note}</p>}
                  {t.dueDate && <p className={cn('mt-0.5 inline-flex items-center gap-1 text-[11px]', !t.done && t.dueDate < today ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground')}><CalendarDays className="size-3" />{fmtDay(t.dueDate)}</p>}
                </div>
                <Button type="button" size="icon-sm" variant="ghost" title="Edit" onClick={() => setEditing(t)}><Pencil className="size-3.5" /></Button>
                <Button type="button" size="icon-sm" variant="ghost" title="Remove" onClick={() => remove(t)}><Trash2 className="size-3.5" /></Button>
              </div>
            ))}
          </div>
        </section>
      ))}
      {editing && <EditTask task={editing} onClose={() => setEditing(null)} onSave={async (d) => { if (await patch(editing, d)) setEditing(null) }} />}
    </div>
  )
}

function EditTask({ task, onClose, onSave }) {
  const [f, setF] = useState({ title: task.title, note: task.note ?? '', dueDate: task.dueDate ?? '' })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Edit task</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1"><Label htmlFor="td-title" className="text-xs">Task</Label>
            <Input id="td-title" value={f.title} maxLength={200} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="td-note" className="text-xs">Note (optional)</Label>
            <Textarea id="td-note" rows={3} value={f.note} maxLength={2000} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="td-due" className="text-xs">Due date (optional)</Label>
            <Input id="td-due" type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} /></div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={!f.title.trim()} onClick={() => onSave({ title: f.title.trim(), note: f.note.trim() || null, dueDate: f.dueDate || null })}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
