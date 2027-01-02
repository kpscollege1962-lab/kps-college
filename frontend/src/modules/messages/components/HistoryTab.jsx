import { Fragment, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ChevronDown, ChevronRight, RotateCcw, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { messageActionService, messageHistoryService } from '../services/messages.service'
import { CHANNEL, STATUS, fmtWhen } from '../utils/messageFormat'

const ALL = 'all'
const STATUSES = [['all', 'Everything'], ['sent', 'Sent'], ['waiting', 'Waiting'], ['failed', 'Not sent'], ['skipped', 'Left out']]
const CHANNELS = [['all', 'WhatsApp and email'], ['whatsapp', 'WhatsApp'], ['email', 'Email']]

// Every message: to whom, about whom, when, by whom it was sent, and why one was not sent.
export default function HistoryTab({ scope, canSend, onChange }) {
  const [params, setParams] = useSearchParams()
  const get = (k) => params.get(k) || ''
  const [text, setText] = useState(get('q'))
  const [open, setOpen] = useState(null)
  const set = (patch) => {
    const next = new URLSearchParams(params)
    next.delete('page')
    for (const [k, v] of Object.entries(patch)) { if (v && v !== ALL) next.set(k, v); else next.delete(k) } // a filter goes back to page 1
    setParams(next, { replace: true })
    setOpen(null)
  }
  const query = {
    ...Object.fromEntries(['status', 'channel', 'from', 'to', 'q', 'page'].map((k) => [k, get(k)]).filter(([, v]) => v)),
    ...(scope.campusId ? { campusId: scope.campusId } : {}),
  }
  const h = useFeeQuery(`history|${JSON.stringify(query)}`, () => messageHistoryService(query))
  const again = async (r) => {
    const res = await messageActionService('send-again', scope.campusId, [r.id])
    if (!res.success) { toast.error(res.message); return }
    toast.success(r.channel === 'email' ? 'The email goes out in a moment' : 'It is under "To send" again')
    h.reload()
    onChange()
  }
  const pick = (name, list, width) => (
    <Select value={get(name) || ALL} onValueChange={(v) => v && set({ [name]: v })}>
      <SelectTrigger className={cn('h-8', width)}><SelectValue>{(v) => list.find((x) => x[0] === v)?.[1]}</SelectValue></SelectTrigger>
      <SelectContent>{list.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
    </Select>
  )
  const data = h.data
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-2">
        {pick('status', STATUSES, 'w-32')}
        {pick('channel', CHANNELS, 'w-44')}
        <label className="flex items-center gap-1 text-xs text-muted-foreground">From<Input type="date" className="h-8 w-36" value={get('from')} max={get('to') || undefined} onChange={(e) => set({ from: e.target.value })} /></label>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">To<Input type="date" className="h-8 w-36" value={get('to')} min={get('from') || undefined} onChange={(e) => set({ to: e.target.value })} /></label>
        <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); set({ q: text.trim() }) }}>
          <Input className="h-8 w-52" value={text} onChange={(e) => setText(e.target.value)} placeholder="Name, number or text" />
          <Button type="submit" size="icon-sm" variant="ghost" aria-label="Search"><Search className="size-3.5" /></Button>
        </form>
        {data && <span className="ml-auto text-xs text-muted-foreground">{data.total} {data.total === 1 ? 'message' : 'messages'}</span>}
      </div>
      {h.loading && <Skeleton className="h-64 w-full rounded-2xl" />}
      {h.error && <Alert variant="destructive"><AlertDescription>{h.error}</AlertDescription></Alert>}
      {data && (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr><th className="w-6" /><th className="px-2 py-2">When</th><th className="px-2 py-2">Message</th><th className="px-2 py-2">About</th><th className="px-2 py-2">To</th><th className="px-2 py-2">State</th><th className="px-2 py-2" /></tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <Fragment key={r.id}>
                  <tr className="cursor-pointer border-t border-border align-top hover:bg-accent/20" onClick={() => setOpen(open === r.id ? null : r.id)}>
                    <td className="pl-2 pt-2">{open === r.id ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}</td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-xs">{fmtWhen(r.at)}</td>
                    <td className="px-2 py-1.5">{r.label}<span className="block text-xs text-muted-foreground">{CHANNEL[r.channel]}{r.test ? ' · test' : ''}</span></td>
                    <td className="px-2 py-1.5">{r.about ?? '—'}{scope.isAll && r.campusName && <span className="block text-xs text-muted-foreground">{r.campusName}</span>}</td>
                    <td className="px-2 py-1.5">{r.name ?? '—'}<span className="block text-xs text-muted-foreground">{r.address ?? 'no number'}</span></td>
                    <td className="px-2 py-1.5">
                      <span className={cn('rounded px-1.5 py-0.5 text-xs font-medium', STATUS[r.status]?.[1])}>{STATUS[r.status]?.[0] ?? r.status}</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {r.status === 'sent' ? `${fmtWhen(r.sentAt)}${r.sentBy ? ` · ${r.sentBy}` : ''}${r.sentTo ? ` · to the test ${r.channel === 'email' ? 'address' : 'number'} ${r.sentTo}` : ''}` : r.note ?? (r.notBefore ? `from ${r.notBefore}` : '')}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      {canSend && ['failed', 'skipped'].includes(r.status) && (
                        <Button type="button" size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); again(r) }}><RotateCcw className="mr-1 size-3.5" />Send again</Button>
                      )}
                    </td>
                  </tr>
                  {open === r.id && (
                    <tr><td /><td colSpan={6} className="px-2 pb-3"><pre dir="auto" className="max-w-xl whitespace-pre-wrap rounded-lg bg-muted/50 p-3 font-sans text-sm">{r.channel === 'email' ? `${r.subject}\n\n` : ''}{r.body}</pre></td></tr>
                  )}
                </Fragment>
              ))}
              {!data.rows.length && <tr><td colSpan={7} className="p-6 text-center text-sm text-muted-foreground">No message here.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {data?.pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button type="button" size="sm" variant="outline" disabled={data.page <= 1} onClick={() => set({ page: String(data.page - 1) })}>Newer</Button>
          <span className="text-xs text-muted-foreground">Page {data.page} of {data.pages}</span>
          <Button type="button" size="sm" variant="outline" disabled={data.page >= data.pages} onClick={() => set({ page: String(data.page + 1) })}>Older</Button>
        </div>
      )}
    </div>
  )
}
