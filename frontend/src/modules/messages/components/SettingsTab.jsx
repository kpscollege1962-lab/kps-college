import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Mail, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { messageSettingsService, saveMessageSettingsService, sendTestEmailService } from '../services/messages.service'
import { FIELD_LABEL, fillText } from '../utils/messageFormat'

const KIND_FIELDS = ['on', 'whatsapp', 'email', 'subject', 'text', 'days']

// Settings of the messages (Super Admin, School Admin; one for both campuses).
export default function SettingsTab({ campusId, onChange }) {
  const q = useFeeQuery('message-settings', () => messageSettingsService(campusId))
  if (q.loading) return <Skeleton className="h-96 w-full rounded-2xl" />
  if (q.error) return <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>
  return <SettingsForm data={q.data} campusId={campusId} onSaved={(d) => { q.setData(d); onChange() }} />
}

function SettingsForm({ data, campusId, onSaved }) {
  const [draft, setDraft] = useState({}) // only what was changed
  const [busy, setBusy] = useState(false)
  const [goLive, setGoLive] = useState(false)
  const v = (f) => draft[f] ?? data[f]
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }))
  const kindOf = (k) => ({ ...k, ...(draft.kinds?.[k.key] ?? {}) })
  const setKind = (key, patch) => setDraft((d) => ({ ...d, kinds: { ...d.kinds, [key]: { ...d.kinds?.[key], ...patch } } }))
  const changed = Object.keys(draft).length > 0

  const save = async (more = {}) => {
    setBusy(true)
    const body = { ...draft, ...more }
    const r = await saveMessageSettingsService(campusId, body)
    setBusy(false)
    setGoLive(false)
    if (!r.success) { toast.error(r.message); return }
    setDraft({})
    onSaved(r.data)
    toast.success('Saved')
  }
  const testEmail = async () => {
    setBusy(true)
    const r = await sendTestEmailService(campusId)
    setBusy(false)
    if (r.success) toast.success(`Sent to ${r.data.to}`)
    else toast.error(r.message)
  }
  const groups = [...new Set(data.kinds.map((k) => k.group))]

  return (
    <div className="space-y-5 pb-16">
      <section className={cn('space-y-3 rounded-2xl border p-4', data.testMode ? 'border-amber-300 dark:border-amber-800' : 'border-border')}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">{data.testMode ? 'Test mode is on' : 'Messages go to the parents and staff'}</h2>
            <p className="text-xs text-muted-foreground">
              {data.testMode
                ? 'Messages are written as usual, but go only to the number and email below. Try them first, then start for real.'
                : 'Switch test mode on to try something without a parent getting it.'}
            </p>
          </div>
          {data.testMode
            ? <Button type="button" disabled={busy || changed} title={changed ? 'Save your changes first' : undefined} onClick={() => setGoLive(true)}>Start for real</Button>
            : <Button type="button" variant="outline" disabled={busy} onClick={() => save({ testMode: true })}>Switch test mode on</Button>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor="ms-phone" className="text-xs">Test number (WhatsApp)</Label>
            <Input id="ms-phone" inputMode="tel" placeholder="0300-1234567" value={v('testPhone')} onChange={(e) => set({ testPhone: e.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="ms-email" className="text-xs">Test email</Label>
            <div className="flex gap-2">
              <Input id="ms-email" type="email" placeholder="you@example.com" value={v('testEmail')} onChange={(e) => set({ testEmail: e.target.value })} />
              <Button type="button" variant="outline" disabled={busy || !data.email.ready || !data.testEmail || draft.testEmail !== undefined} onClick={testEmail}><Mail className="mr-1 size-4" />Send a test</Button>
            </div></div>
        </div>
        <p className="text-xs text-muted-foreground">
          {data.email.ready ? <>Emails are sent from <b>{data.email.account}</b>.</> : 'Email is not set up on the server yet (SMTP_USER and SMTP_PASS in backend/.env).'}
        </p>
      </section>

      <section className="grid gap-3 rounded-2xl border border-border p-4 sm:grid-cols-2">
        <div className="space-y-1"><Label htmlFor="ms-greet" className="text-xs">First line of every message</Label>
          <Textarea id="ms-greet" rows={2} dir="auto" maxLength={500} value={v('greeting')} onChange={(e) => set({ greeting: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="ms-sign" className="text-xs">Last lines of every message</Label>
          <Textarea id="ms-sign" rows={2} dir="auto" maxLength={500} value={v('signature')} onChange={(e) => set({ signature: e.target.value })} /></div>
        <p className="text-xs text-muted-foreground sm:col-span-2">{'{school}'} prints the school name, {'{campus}'} the campus name.</p>
      </section>

      {groups.map((g) => (
        <section key={g} className="space-y-2">
          <h2 className="text-sm font-semibold">{g}</h2>
          <div className="divide-y divide-border rounded-2xl border border-border">
            {data.kinds.filter((k) => k.group === g).map((k) => (
              <KindRow key={k.key} kind={kindOf(k)} greeting={v('greeting')} signature={v('signature')} onChange={(patch) => setKind(k.key, patch)} />
            ))}
          </div>
        </section>
      ))}

      {changed && (
        <div className="sticky bottom-3 z-10 flex items-center justify-end gap-2 rounded-xl border border-border bg-card p-3 shadow-lg">
          <span className="mr-auto text-sm">Changes are not saved yet.</span>
          <Button type="button" variant="outline" disabled={busy} onClick={() => setDraft({})}>Undo changes</Button>
          <Button type="button" disabled={busy} onClick={() => save()}>{busy ? 'Saving…' : 'Save'}</Button>
        </div>
      )}

      <Dialog open={goLive} onOpenChange={(o) => !busy && setGoLive(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Start sending to parents and staff?</DialogTitle>
            <DialogDescription>
              From now on new emails go to the real people by themselves, and WhatsApp opens the real numbers. Messages made while testing are removed and never sent.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setGoLive(false)}>Cancel</Button>
            <Button type="button" disabled={busy} onClick={() => save({ testMode: false })}>{busy ? 'Saving…' : 'Start for real'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// One kind of message: on / off, how it goes, and its wording.
function KindRow({ kind: k, greeting, signature, onChange }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const insert = (field) => {
    const el = box.current
    const at = el ? [el.selectionStart, el.selectionEnd] : [k.text.length, k.text.length]
    const add = `{${field}}`
    onChange({ text: k.text.slice(0, at[0]) + add + k.text.slice(at[1]) })
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at[0] + add.length, at[0] + add.length) })
  }
  const ready = k.text === k.defaultText && k.subject === k.defaultSubject
  return (
    <div className="p-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Switch checked={k.on} onCheckedChange={(on) => onChange({ on })} aria-label={k.label} />
        <div className={cn('min-w-0 flex-1 basis-64', !k.on && 'opacity-60')}>
          <p className="text-sm font-medium">{k.label} <span className="text-xs font-normal text-muted-foreground">to the {k.to.replace(/^the /, '')}</span></p>
          <p className="text-xs text-muted-foreground">{k.when}</p>
        </div>
        <label className="flex items-center gap-1.5 text-xs"><Checkbox disabled={!k.on} checked={k.whatsapp} onCheckedChange={(c) => onChange({ whatsapp: Boolean(c) })} />WhatsApp</label>
        <label className="flex items-center gap-1.5 text-xs"><Checkbox disabled={!k.on} checked={k.email} onCheckedChange={(c) => onChange({ email: Boolean(c) })} />Email</label>
        <Button type="button" size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Change wording'}</Button>
      </div>
      {k.daysLabel && k.on && (
        <label className="mt-2 flex items-center gap-2 pl-12 text-xs">{k.daysLabel}
          <Input type="number" min={k.daysMin} max={k.daysMax} className="h-7 w-16" value={k.days} onChange={(e) => onChange({ days: e.target.value === '' ? '' : Number(e.target.value) })} /></label>
      )}
      {open && (
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <div className="space-y-2">
            {k.email && (
              <div className="space-y-1"><Label className="text-xs">Subject of the email</Label>
                <Input dir="auto" maxLength={150} value={k.subject} onChange={(e) => onChange({ subject: e.target.value })} /></div>
            )}
            <div className="space-y-1"><Label className="text-xs">Message</Label>
              <Textarea ref={box} dir="auto" rows={5} maxLength={1500} value={k.text} onChange={(e) => onChange({ text: e.target.value })} /></div>
            <div className="flex flex-wrap gap-1">
              {k.fields.map((f) => (
                <button key={f} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => insert(f)}
                  className="rounded-md border border-border px-2 py-0.5 text-xs hover:bg-accent/40">+ {FIELD_LABEL[f] ?? f}</button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">You may write in Urdu too. A line whose details are empty is left out by itself.</p>
            {!ready && <Button type="button" size="sm" variant="ghost" onClick={() => onChange({ text: k.defaultText, subject: k.defaultSubject })}><RotateCcw className="mr-1 size-3.5" />Ready wording</Button>}
          </div>
          <div className="space-y-1"><p className="text-xs text-muted-foreground">Example</p>
            <pre dir="auto" className="whitespace-pre-wrap rounded-lg bg-emerald-50 p-3 font-sans text-sm text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-50">
              {[fillText(greeting, { school: 'Khyber Public School And College', campus: 'Male Campus' }), fillText(k.text), fillText(signature, { school: 'Khyber Public School And College', campus: 'Male Campus' })].filter(Boolean).join('\n\n')}
            </pre></div>
        </div>
      )}
    </div>
  )
}
