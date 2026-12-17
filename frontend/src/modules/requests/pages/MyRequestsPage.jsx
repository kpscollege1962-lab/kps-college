import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { CalendarDays, FileText, MessageSquareWarning, Paperclip, Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toLocalDateString } from '@/lib/dateUtils'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { myRequestsService, createMyRequestService, cancelMyRequestService } from '../services/requests.service'
import { REQUEST_KINDS, fmtDay, fmtWhen, kindLabel, leaveDays } from '../utils/requestFormat'
import StatusPill from '../components/StatusPill'

const KIND_ICON = { leave: CalendarDays, document: FileText, complaint: MessageSquareWarning }

// Student → My requests: apply for leave, ask for a document (birth certificate, bonafide,
// character certificate, duplicate SLC…) or lodge a complaint; see the office's answer.
// URL: kind (leave | document | complaint), new=1 opens the form.
export default function MyRequestsPage() {
  const [params, setParams] = useSearchParams()
  const q = useFeeQuery('my-requests', () => myRequestsService())
  const kind = REQUEST_KINDS.some((k) => k.value === params.get('kind')) ? params.get('kind') : 'all'
  const creating = params.get('new') === '1'
  const set = (patch) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k) }
    setParams(next, { replace: true })
  }
  const all = q.data?.requests ?? []
  const rows = kind === 'all' ? all : all.filter((r) => r.type === kind)

  const cancel = async (r) => {
    if (!window.confirm('Cancel this request?')) return
    const res = await cancelMyRequestService(r.id)
    if (!res.success) { toast.error(res.message); return }
    toast.success('Request cancelled')
    q.reload()
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My requests</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Apply for leave, ask for a document or lodge a complaint. The school office answers here.</p>
        </div>
        <Button type="button" size="sm" onClick={() => set({ new: '1' })}><Plus className="mr-1 size-3.5" />New request</Button>
      </div>

      <div className="flex flex-wrap gap-1">
        {[{ value: 'all', label: 'All' }, ...REQUEST_KINDS].map((k) => (
          <Button key={k.value} type="button" size="xs" variant={kind === k.value ? 'default' : 'outline'} onClick={() => set({ kind: k.value === 'all' ? null : k.value })}>
            {k.label}{q.data ? ` (${k.value === 'all' ? all.length : all.filter((r) => r.type === k.value).length})` : ''}
          </Button>
        ))}
      </div>

      {q.loading && <Skeleton className="h-40 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !rows.length && (
        <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
          No requests yet. Press “New request” to apply for leave, ask for a document or lodge a complaint.
        </div>
      )}
      <div className="space-y-2">
        {rows.map((r) => {
          const Icon = KIND_ICON[r.type]
          return (
            <article key={r.id} className="space-y-2 rounded-2xl border border-border bg-card p-4">
              <div className="flex items-start gap-3">
                <Icon className="mt-0.5 size-5 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{r.subject}</p>
                  <p className="text-xs text-muted-foreground">
                    {kindLabel(r.type)}
                    {r.type === 'leave' && <> · {fmtDay(r.fromDate)}{r.toDate !== r.fromDate ? ` to ${fmtDay(r.toDate)}` : ''} ({leaveDays(r.fromDate, r.toDate)} day{leaveDays(r.fromDate, r.toDate) > 1 ? 's' : ''})</>}
                    {' · '}sent {fmtWhen(r.createdAt)}
                  </p>
                </div>
                <StatusPill status={r.status} />
              </div>
              {r.details && <p className="whitespace-pre-line text-sm" dir="auto">{r.details}</p>}
              {r.attachment && (
                <a href={r.attachment.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                  <Paperclip className="size-3.5" />{r.attachment.name || 'Attachment'}
                </a>
              )}
              {r.reply && (
                <div className="rounded-xl bg-muted/60 p-3 text-sm">
                  <p className="text-[11px] font-medium text-muted-foreground">School office{r.handledBy ? ` · ${r.handledBy}` : ''}{r.handledAt ? ` · ${fmtWhen(r.handledAt)}` : ''}</p>
                  <p className="whitespace-pre-line" dir="auto">{r.reply}</p>
                </div>
              )}
              {r.type === 'document' && r.status === 'issued' && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400">Issued: see it under Cards &amp; certificates → My cards &amp; certificates (download / print), or collect it from the office.</p>
              )}
              {r.status === 'pending' && (
                <Button type="button" size="xs" variant="ghost" className="text-destructive" onClick={() => cancel(r)}><X className="mr-1 size-3.5" />Cancel request</Button>
              )}
            </article>
          )
        })}
      </div>

      {creating && q.data && (
        <NewRequestDialog
          documentTypes={q.data.documentTypes}
          canAskDuplicateSlc={q.data.canAskDuplicateSlc}
          startKind={kind === 'all' ? null : kind}
          onClose={() => set({ new: null })}
          onSent={() => { set({ new: null }); q.reload() }}
        />
      )}
    </div>
  )
}

function NewRequestDialog({ documentTypes, canAskDuplicateSlc, startKind, onClose, onSent }) {
  const today = toLocalDateString()
  const [kind, setKind] = useState(startKind)
  const [f, setF] = useState({ fromDate: today, toDate: today, documentType: '', subject: '', details: '' })
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef(null)
  const set = (p) => setF((x) => ({ ...x, ...p }))

  const problem = !kind ? null
    : kind === 'leave' ? (!f.fromDate ? 'Choose the first day' : f.toDate < f.fromDate ? 'The last day is before the first day' : !f.details.trim() ? 'Write the reason' : null)
      : kind === 'document' ? (!f.documentType ? 'Choose the document' : f.documentType === 'other' && !f.subject.trim() ? 'Write which document' : null)
        : (!f.subject.trim() ? 'Write what it is about' : !f.details.trim() ? 'Write the complaint' : null)

  const send = async () => {
    setBusy(true)
    const data = { type: kind, details: f.details.trim(), subject: f.subject.trim() }
    if (kind === 'leave') Object.assign(data, { fromDate: f.fromDate, toDate: f.toDate || f.fromDate })
    if (kind === 'document') data.documentType = f.documentType
    const r = await createMyRequestService(data, file)
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Request sent to the school office')
    onSent()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{kind ? `New request: ${kindLabel(kind).toLowerCase()}` : 'New request'}</DialogTitle>
          <DialogDescription>{kind ? REQUEST_KINDS.find((k) => k.value === kind).hint : 'What do you want to ask the school office?'}</DialogDescription>
        </DialogHeader>

        {!kind ? (
          <div className="grid gap-2 sm:grid-cols-3">
            {REQUEST_KINDS.map((k) => {
              const Icon = KIND_ICON[k.value]
              return (
                <button key={k.value} type="button" onClick={() => setKind(k.value)}
                  className="flex flex-col items-start gap-1 rounded-xl border border-border bg-card p-3 text-left hover:border-primary hover:bg-primary/5">
                  <Icon className="size-5 text-primary" />
                  <span className="font-semibold">{k.label}</span>
                  <span className="text-[11px] text-muted-foreground">{k.hint}</span>
                </button>
              )
            })}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {kind === 'leave' && (
              <>
                <div className="space-y-1"><Label htmlFor="rq-from" className="text-xs">From</Label>
                  <Input id="rq-from" type="date" value={f.fromDate} onChange={(e) => set({ fromDate: e.target.value, ...(f.toDate < e.target.value ? { toDate: e.target.value } : {}) })} /></div>
                <div className="space-y-1"><Label htmlFor="rq-to" className="text-xs">To</Label>
                  <Input id="rq-to" type="date" value={f.toDate} min={f.fromDate} onChange={(e) => set({ toDate: e.target.value })} /></div>
                <p className="text-xs text-muted-foreground sm:col-span-2">{leaveDays(f.fromDate, f.toDate)} day(s)</p>
              </>
            )}
            {kind === 'document' && (
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Document</Label>
                <Select value={f.documentType} onValueChange={(v) => v && set({ documentType: v })}>
                  <SelectTrigger className="w-full"><SelectValue>{(v) => documentTypes.find((d) => d.value === v)?.label ?? 'Choose the document'}</SelectValue></SelectTrigger>
                  <SelectContent>
                    {documentTypes.map((d) => (
                      <SelectItem key={d.value} value={d.value} disabled={d.value === 'duplicate_slc' && !canAskDuplicateSlc}>
                        {d.label}{d.value === 'duplicate_slc' && !canAskDuplicateSlc ? ' (only after the SLC was issued once)' : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {(kind === 'complaint' || (kind === 'document' && f.documentType === 'other')) && (
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="rq-subject" className="text-xs">{kind === 'complaint' ? 'About' : 'Which document'}</Label>
                <Input id="rq-subject" dir="auto" maxLength={200} value={f.subject} onChange={(e) => set({ subject: e.target.value })} />
              </div>
            )}
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="rq-details" className="text-xs">
                {kind === 'leave' ? 'Reason' : kind === 'document' ? 'Purpose (optional), e.g. for admission in another school' : 'Complaint'}
              </Label>
              <Textarea id="rq-details" rows={4} dir="auto" maxLength={5000} value={f.details} onChange={(e) => set({ details: e.target.value })} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden"
                onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x && x.size > 10 * 1024 * 1024) { toast.error('At most 10 MB'); return } setFile(x ?? null) }} />
              {file ? (
                <p className="flex items-center gap-2 text-sm"><Paperclip className="size-3.5" />{file.name}
                  <Button type="button" size="icon-sm" variant="ghost" onClick={() => setFile(null)}><X className="size-3.5" /></Button></p>
              ) : (
                <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
                  <Paperclip className="mr-1 size-3.5" />Attach a photo or PDF (optional{kind === 'leave' ? ', e.g. a medical slip' : ''})
                </Button>
              )}
            </div>
          </div>
        )}

        <DialogFooter className="gap-2">
          {problem && <p className={cn('mr-auto self-center text-xs text-muted-foreground')}>{problem}</p>}
          {kind && !startKind && <Button type="button" variant="ghost" disabled={busy} onClick={() => setKind(null)}>Back</Button>}
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
          {kind && <Button type="button" disabled={busy || Boolean(problem)} onClick={send}>{busy ? 'Sending…' : 'Send'}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
