import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ChevronDown, ChevronRight, Search, Send, Undo2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { messageActionService, messagesToSendService } from '../services/messages.service'
import { WAYS, onPhone, openWhatsApp, savedWay, saveWay } from '../utils/whatsapp'

const SHOWN = 100

// The WhatsApp messages waiting for the office: one line per parent / staff member (a parent with
// three children gets one message). Send opens WhatsApp with everything filled in and marks it sent.
export default function ToSendTab({ scope, canSend, total, onChange }) {
  const [kind, setKind] = useState('')
  const [text, setText] = useState('')
  const [way, setWay] = useState(savedWay)
  const [open, setOpen] = useState(null)
  const [last, setLast] = useState(null) // the one just opened: can be put back
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const q = useFeeQuery(`to-send|${scope.campusId ?? 'all'}|${kind}`, () => messagesToSendService(scope.campusId, kind))
  const { reload } = q
  const data = q.data
  const groups = useMemo(() => {
    const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const list = data?.groups ?? []
    if (!words.length) return list
    return list.filter((g) => {
      const hay = `${g.name ?? ''} ${g.phone} ${g.phone.replace(/\D/g, '')} ${g.items.map((i) => `${i.about} ${i.label}`).join(' ')}`.toLowerCase()
      return words.every((w) => hay.includes(w))
    })
  }, [data, text])
  const all = (data?.counts ?? []).reduce((n, c) => n + c.count, 0)
  // new ones came, or another person sent some: load the list again (not after every own click)
  useEffect(() => { if (data && total !== all) reload() }, [total]) // eslint-disable-line react-hooks/exhaustive-deps

  const noTestNumber = data?.testMode && !groups.some((g) => g.to)
  // taken out of the list here at once, with the numbers on the buttons
  const without = (ids) => {
    const gone = new Set(ids)
    q.setData((d) => {
      if (!d) return d
      const minus = {}
      for (const g of d.groups) for (const i of g.items) if (gone.has(i.id)) minus[i.kind] = (minus[i.kind] ?? 0) + 1
      return {
        ...d, groups: d.groups.filter((g) => !g.ids.some((id) => gone.has(id))),
        counts: d.counts.map((c) => ({ ...c, count: c.count - (minus[c.kind] ?? 0) })).filter((c) => c.count > 0),
      }
    })
    onChange(-ids.length)
  }

  const send = async (g) => {
    if (!g?.to) { toast.error('Write your test number under Settings first'); return }
    if (!openWhatsApp(g.to, g.text, way)) { toast.error('The browser blocked the WhatsApp window. Allow pop-ups for this page and try again.'); return }
    without(g.ids)
    setLast(g)
    const r = await messageActionService('sent', scope.campusId, g.ids)
    if (!r.success) { toast.error(r.message); setLast(null); reload(); onChange() }
  }
  const undo = async () => {
    const g = last
    setLast(null)
    const r = await messageActionService('unsent', scope.campusId, g.ids)
    if (!r.success) toast.error(r.message)
    reload()
    onChange()
  }
  const leaveOut = async (ids) => {
    setBusy(true)
    const r = await messageActionService('leave-out', scope.campusId, ids)
    setBusy(false)
    setConfirm(false)
    if (!r.success) { toast.error(r.message); return }
    without(ids)
  }

  if (q.loading) return <Skeleton className="h-64 w-full rounded-2xl" />
  if (q.error) return <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>
  if (!all && !last) return <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No WhatsApp message is waiting. A new one comes here by itself, for example when a register is submitted or challans are made.</p>

  return (
    <div className="space-y-3">
      {canSend && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3">
          <Button type="button" size="lg" disabled={!groups.length || noTestNumber} onClick={() => send(groups[0])}>
            <Send className="mr-1.5 size-4" />Send next ({groups.length} left)
          </Button>
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">
            WhatsApp opens with the message written. Press <b>Send</b> there, come back here and click again for the next parent.
          </p>
          {!onPhone() && (
            <Select value={way} onValueChange={(v) => { if (v) { setWay(v); saveWay(v) } }}>
              <SelectTrigger className="h-8 w-64 text-xs" aria-label="Open with"><SelectValue>{(v) => WAYS.find((w) => w[0] === v)?.[1]}</SelectValue></SelectTrigger>
              <SelectContent>{WAYS.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
            </Select>
          )}
        </div>
      )}
      {noTestNumber && <p className="text-sm text-amber-700 dark:text-amber-300">Test mode is on and no test number is written (Settings), so nothing can be opened yet.</p>}
      {last && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-100">
          <span className="min-w-0 flex-1">Opened in WhatsApp: <b>{last.name ?? last.phone}</b> ({last.items.map((i) => i.about).filter(Boolean)[0]})</span>
          <Button type="button" size="sm" variant="outline" onClick={undo}><Undo2 className="mr-1 size-3.5" />I did not send it</Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setKind('')} className={cn('rounded-md border px-2 py-1 text-xs', !kind ? 'border-primary text-primary' : 'border-border hover:bg-accent/40')}>All <b>{all}</b></button>
        {(data?.counts ?? []).map((c) => (
          <button key={c.kind} type="button" onClick={() => setKind(kind === c.kind ? '' : c.kind)}
            className={cn('rounded-md border px-2 py-1 text-xs', kind === c.kind ? 'border-primary text-primary' : 'border-border hover:bg-accent/40')}>{c.label} <b>{c.count}</b></button>
        ))}
        <span className="relative ml-auto"><Search className="absolute left-2 top-2 size-4 text-muted-foreground" />
          <Input className="h-8 w-56 pl-8" value={text} onChange={(e) => setText(e.target.value)} placeholder="Student, parent or number" aria-label="Search" /></span>
        {canSend && groups.length > 0 && <Button type="button" size="sm" variant="ghost" onClick={() => setConfirm(true)}>Leave out all shown</Button>}
      </div>

      <ul className="divide-y divide-border rounded-xl border border-border">
        {groups.slice(0, SHOWN).map((g) => (
          <li key={g.key} className="px-3 py-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={open === g.key} onClick={() => setOpen(open === g.key ? null : g.key)}>
                {open === g.key ? <ChevronDown className="size-4 shrink-0" /> : <ChevronRight className="size-4 shrink-0" />}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{g.name ?? 'Parent'} <span className="font-normal text-muted-foreground">{g.phone}</span></span>
                  <span className="block truncate text-xs text-muted-foreground">{g.items.map((i) => `${i.label}: ${i.about ?? ''}`).join(' · ')}{scope.isAll && g.campusName ? ` · ${g.campusName}` : ''}</span>
                </span>
              </button>
              {canSend && (
                <span className="flex items-center gap-1">
                  <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => leaveOut(g.ids)}>Leave out</Button>
                  <Button type="button" size="sm" variant="outline" disabled={!g.to} onClick={() => send(g)}><Send className="mr-1 size-3.5" />Send</Button>
                </span>
              )}
            </div>
            {open === g.key && <pre dir="auto" className="mt-2 max-w-xl whitespace-pre-wrap rounded-lg bg-emerald-50 p-3 font-sans text-sm text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-50">{g.text}</pre>}
          </li>
        ))}
        {!groups.length && <li className="p-6 text-center text-sm text-muted-foreground">{text ? 'Nobody matches the search.' : 'Nothing left to send here.'}</li>}
      </ul>
      {groups.length > SHOWN && <p className="text-xs text-muted-foreground">The first {SHOWN} of {groups.length} are shown; the rest follow as you send.</p>}

      <Dialog open={confirm} onOpenChange={(o) => !busy && setConfirm(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Leave out {groups.length} {groups.length === 1 ? 'message' : 'messages'}?</DialogTitle>
            <DialogDescription>They will not be sent. They stay in the History, where &quot;Send again&quot; brings one back.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirm(false)}>Cancel</Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={() => leaveOut(groups.flatMap((g) => g.ids))}>{busy ? 'Saving…' : 'Leave out'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
