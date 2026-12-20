import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { Paperclip, Search } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'
import CampusFilter from '@/shells/portal/components/CampusFilter'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { studentRequestsService, answerRequestService } from '../services/requests.service'
import { OFFICE_STATUSES, REQUEST_KINDS, STATUS, fmtDay, fmtWhen, kindLabel, leaveDays } from '../utils/requestFormat'
import StatusPill from '../components/StatusPill'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'

const STATUS_FILTERS = [['open', 'Not finished'], ['all', 'All'], ...Object.entries(STATUS).map(([v, s]) => [v, s.label])]

// Office → Students' requests (one campus): leave applications, document requests, complaints.
// Answer = a status (approve / reject / resolve / issued…) and a reply the student reads.
// Approved leave shows on the class's attendance register for those days.
// URL: campus, kind, status (default open), q.
export default function StudentRequestsPage() {
  const scope = useCampusScope()
  const campusId = scope.campusId
  const ability = useAbility(AbilityContext)
  const canAnswer = ability.can('update', 'StudentRequest')
  const [params, setParams] = useSearchParams()
  const kind = REQUEST_KINDS.some((k) => k.value === params.get('kind')) ? params.get('kind') : 'all'
  const status = STATUS_FILTERS.some(([v]) => v === params.get('status')) ? params.get('status') : 'open'
  const search = params.get('q') || ''
  const [text, setText] = useState(search)
  const [open, setOpen] = useState(null)
  const set = (patch) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k) }
    setParams(next, { replace: true })
  }
  const query = { ...(kind !== 'all' ? { type: kind } : {}), ...(status !== 'all' ? { status } : {}), ...(search ? { q: search } : {}) }
  const q = useFeeQuery(campusId ? `${campusId}|student-requests|${JSON.stringify(query)}` : null, () => studentRequestsService(campusId, query))
  const rows = q.data?.requests ?? []
  const sort = useTableSort(rows, {
    sent: (r) => r.createdAt, name: (r) => r.student?.name, cls: (r) => `${r.className ?? ''} ${r.sectionName ?? ''}`,
    kind: (r) => kindLabel(r.type), subject: (r) => r.subject, status: (r) => r.status,
  })
  const openCounts = q.data?.open ?? {}

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Students&apos; requests</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Leave applications, document requests and complaints from students. Approved leave shows on the attendance register.</p>
        </div>
        <CampusFilter scope={scope} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1">
          {[{ value: 'all', label: 'All kinds' }, ...REQUEST_KINDS].map((k) => {
            const n = k.value === 'all' ? Object.values(openCounts).reduce((a, b) => a + b, 0) : openCounts[k.value] ?? 0
            return (
              <Button key={k.value} type="button" size="xs" variant={kind === k.value ? 'default' : 'outline'} onClick={() => set({ kind: k.value === 'all' ? null : k.value })}>
                {k.label}{n ? <span className="ml-1 rounded-full bg-amber-500 px-1.5 text-[10px] text-white">{n}</span> : null}
              </Button>
            )
          })}
        </div>
        <Select value={status} onValueChange={(v) => v && set({ status: v === 'open' ? null : v })}>
          <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => STATUS_FILTERS.find(([x]) => x === v)?.[1]}</SelectValue></SelectTrigger>
          <SelectContent>{STATUS_FILTERS.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
        </Select>
        <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); set({ q: text.trim() }) }}>
          <Input className="h-8 w-56" value={text} onChange={(e) => setText(e.target.value)} placeholder="Student name or GR No." />
          <Button type="submit" size="icon-sm" variant="ghost"><Search className="size-3.5" /></Button>
        </form>
      </div>

      {!campusId && <p className="text-sm text-muted-foreground">Loading campuses…</p>}
      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !rows.length && <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">No requests here.</div>}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                {[['sent', 'Sent'], ['name', 'Student'], ['cls', 'Class'], ['kind', 'Kind'], ['subject', 'Request'], ['status', 'Status']].map(([k, h]) => <SortHead key={k} sort={sort} k={k} className="px-3 py-2 font-medium">{h}</SortHead>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sort.rows.map((r) => (
                <tr key={r.id} onClick={() => setOpen(r)} className="cursor-pointer hover:bg-accent/30">
                  <td className="whitespace-nowrap px-3 py-2 text-xs">{fmtWhen(r.createdAt)}</td>
                  <td className="px-3 py-2"><p className="font-medium">{r.student?.name}</p><p className="font-mono text-[11px] text-muted-foreground">{r.student?.grNo}</p></td>
                  <td className="whitespace-nowrap px-3 py-2"><RichText text={classLabelText(r.className, r.sectionName)} ordinal /></td>
                  <td className="px-3 py-2">{kindLabel(r.type)}</td>
                  <td className="px-3 py-2">
                    <p>{r.subject}</p>
                    {r.type === 'leave' && <p className="text-[11px] text-muted-foreground">{fmtDay(r.fromDate)}{r.toDate !== r.fromDate ? ` – ${fmtDay(r.toDate)}` : ''} · {leaveDays(r.fromDate, r.toDate)} day(s)</p>}
                  </td>
                  <td className="px-3 py-2"><StatusPill status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {open && <AnswerDialog campusId={campusId} request={open} canAnswer={canAnswer} campusQuery={scope.canPick ? `?campus=${campusId}` : ''}
        onClose={() => setOpen(null)} onSaved={() => { setOpen(null); q.reload() }} />}
    </div>
  )
}

function AnswerDialog({ campusId, request: r, canAnswer, campusQuery, onClose, onSaved }) {
  const choices = OFFICE_STATUSES[r.type]
  const [status, setStatus] = useState(r.status === 'cancelled' ? null : r.status)
  const [reply, setReply] = useState(r.reply ?? '')
  const [busy, setBusy] = useState(false)
  const locked = !canAnswer || r.status === 'cancelled'
  const save = async () => {
    setBusy(true)
    const res = await answerRequestService(campusId, r.id, { status, reply })
    setBusy(false)
    if (!res.success) { toast.error(res.message); return }
    toast.success('Answer saved: the student sees it in My requests')
    onSaved()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{kindLabel(r.type)}: {r.subject}</DialogTitle>
          <DialogDescription>
            {r.student?.name} · GR {r.student?.grNo}{r.student?.fatherName ? ` · ${r.student.fatherName}` : ''} · <RichText text={classLabelText(r.className, r.sectionName)} ordinal />
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <StatusPill status={r.status} /> sent {fmtWhen(r.createdAt)}
            {r.handledBy && <> · last answered by {r.handledBy}{r.handledAt ? `, ${fmtWhen(r.handledAt)}` : ''}</>}
          </div>
          {r.type === 'leave' && (
            <p><b>{fmtDay(r.fromDate)}</b>{r.toDate !== r.fromDate ? <> to <b>{fmtDay(r.toDate)}</b></> : null} · {leaveDays(r.fromDate, r.toDate)} day(s)</p>
          )}
          {r.documentLabel && r.documentType !== 'other' && <p><b>Document:</b> {r.documentLabel}</p>}
          {r.details && <p className="whitespace-pre-line rounded-xl bg-muted/60 p-3" dir="auto">{r.details}</p>}
          {r.attachment && (
            <a href={r.attachment.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
              <Paperclip className="size-3.5" />{r.attachment.name || 'Attachment'}
            </a>
          )}
          {r.type === 'document' && (
            <p className="text-xs text-muted-foreground">
              Make the certificate in <Link className="text-primary hover:underline" to={`/portal/cards/issue${campusQuery}`}>Cards &amp; certificates → Issue cards</Link> (it then shows in the student&apos;s My cards &amp; certificates), then mark this request Issued.
            </p>
          )}
          {r.status === 'cancelled' ? <p className="text-muted-foreground">The student cancelled this request.</p> : (
            <>
              <div className="space-y-1">
                <Label className="text-xs">Answer</Label>
                <div className="flex flex-wrap gap-1">
                  {choices.map((s) => (
                    <Button key={s} type="button" size="sm" disabled={locked} variant={status === s ? 'default' : 'outline'}
                      className={cn(status === s && s === 'rejected' && 'bg-destructive text-white hover:bg-destructive/90')} onClick={() => setStatus(s)}>
                      {STATUS[s].label}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="rq-reply" className="text-xs">Reply to the student{status === 'rejected' ? ' (the reason: needed)' : ' (optional)'}</Label>
                <Textarea id="rq-reply" rows={3} dir="auto" maxLength={5000} disabled={locked} value={reply} onChange={(e) => setReply(e.target.value)} />
              </div>
            </>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Close</Button>
          {!locked && <Button type="button" disabled={busy || (status === 'rejected' && !reply.trim())} onClick={save}>{busy ? 'Saving…' : 'Save answer'}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
