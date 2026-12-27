import { useState } from 'react'
import { toast } from 'sonner'
import { FileText, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { fmtDay, fmtWhen } from '../utils/discipline'

// Disciplinary records as cards (newest first). `showPerson` = the campus list (names shown);
// `onDelete(record)` = only for the Super Admin (returns the service answer).
export default function RecordsList({ records, showPerson, onDelete, empty = 'No disciplinary records.' }) {
  const [removing, setRemoving] = useState(null)
  const [busy, setBusy] = useState(false)
  if (!records.length) return <div className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">{empty}</div>
  const remove = async () => {
    setBusy(true)
    const res = await onDelete(removing)
    setBusy(false)
    if (!res.success) { toast.error(res.message); return }
    toast.success('Record deleted')
    setRemoving(null)
  }
  return (
    <div className="space-y-2">
      {records.map((r) => (
        <div key={r.id} className="rounded-2xl border border-border bg-card p-3">
          <div className="flex flex-wrap items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-foreground">
                {fmtDay(r.incidentDate)} · <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">{r.categoryLabel}</span>
                {r.campusName && !showPerson ? ` · ${r.campusName}` : ''}
              </p>
              {showPerson && (
                <p className="mt-1 text-sm font-semibold">
                  {r.person?.fullName}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">
                    {r.kind === 'student'
                      ? <>GR {r.person?.grNo} · <RichText text={classLabelText(r.person?.className, r.person?.sectionName)} ordinal /></>
                      : r.person?.cnic}
                  </span>
                </p>
              )}
              <p className="mt-1 font-medium">{r.title}</p>
              {r.details && <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{r.details}</p>}
              {r.rule && <p className="mt-1 text-xs"><span className="text-muted-foreground">Rule broken:</span> {r.rule.title}</p>}
              {r.actionTaken && <p className="mt-1 text-xs"><span className="text-muted-foreground">Action taken:</span> {r.actionTaken}</p>}
              <p className="mt-1 text-[11px] text-muted-foreground">Added by {r.createdByName ?? '—'} · {fmtWhen(r.createdAt)}</p>
            </div>
            <div className="flex items-center gap-1">
              {r.file && (
                <a href={r.file.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs hover:bg-accent/40">
                  <FileText className="size-3.5" />{r.file.name ? (r.file.name.length > 24 ? `${r.file.name.slice(0, 22)}…` : r.file.name) : 'Upload'}
                </a>
              )}
              {onDelete && <Button type="button" size="icon-sm" variant="ghost" aria-label="Delete the record" onClick={() => setRemoving(r)}><Trash2 className="size-3.5 text-destructive" /></Button>}
            </div>
          </div>
        </div>
      ))}
      <Dialog open={Boolean(removing)} onOpenChange={(v) => !v && !busy && setRemoving(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this record?</DialogTitle>
            <DialogDescription>“{removing?.title}” ({fmtDay(removing?.incidentDate)}) and its upload are removed for good. Only for a wrong entry.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRemoving(null)} disabled={busy}>Keep it</Button>
            <Button type="button" variant="destructive" onClick={remove} disabled={busy}>{busy ? 'Deleting…' : 'Delete'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
