import { useMemo, useState } from 'react'
import { Link, useOutletContext, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ArrowLeft, Download, FileDown, Pencil, Printer, RefreshCw, Search, Undo2, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { classLabelText } from '@/modules/homework/utils/labels'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import SigningBar from '@/modules/signatures/components/SigningBar'
import { issueSigningService, signIssueService, withdrawSignatureService } from '@/modules/signatures/services/signatures.service'
import { issueService, reissueService, updateIssueService, updateItemService, withdrawIssueService } from '../services/cards.service'
import { KINDS, isCardSize } from '../utils/design'
import { cardData, dmy, hasValidity, todayIso } from '../utils/fields'
import CardThumb from '../components/CardThumb'
import CardPrint from '../components/CardPrint'
import { useCardExport } from '../components/useCardExport'

const usesExtra = (design) => design.sides.some((s) => s.elements.some((e) => e.type === 'text' && /\{extra\}/.test(e.text?.content ?? '')))

// /portal/cards/issued/:issueId: everyone who got this card. Print all (or the ones shown), download
// one, withdraw one or all, change a person's own line, Re-issue (the template's current design and
// everyone's current details; card numbers stay).
export default function IssueDetailPage() {
  const { issueId } = useParams()
  const { campusId, canIssue, withCampus } = useOutletContext()
  const q = useFeeQuery(`card-issue:${campusId}:${issueId}`, () => issueService(campusId, issueId))
  const [search, setSearch] = useState('')
  const [chosenId, setChosenId] = useState(null)
  const [dialog, setDialog] = useState(null) // 'edit' | 'withdraw' | 'reissue' | { item, mode: 'line' | 'withdraw' }
  const [busy, setBusy] = useState(false)
  const printJob = usePrintJob()
  const exporter = useCardExport()

  // certificates are signed digitally by the Principal (step 52); any change cancels the signature
  const isCert = q.data?.issue?.kind === 'certificate'
  // ?sign=1 (Issue page "Sign it now"): open the Sign dialog once
  const [params, setParams] = useSearchParams()
  const autoSign = params.get('sign') === '1'
  const sig = useFeeQuery(isCert ? `card-issue-sig:${campusId}:${issueId}` : null, () => issueSigningService(campusId, issueId))
  const loaded = q.data?.issue
  const issue = loaded && isCert ? { ...loaded, signing: sig.data ?? { complete: false, slots: [] } } : loaded
  const items = useMemo(() => q.data?.items ?? [], [q.data])
  const needle = search.trim().toLowerCase()
  const shown = useMemo(() => items.filter((it) => !needle || [it.data?.name, it.data?.father_name, it.data?.gr_no, it.data?.class, it.code, it.data?.employee_no]
    .some((v) => String(v ?? '').toLowerCase().includes(needle))), [items, needle])

  if (q.error) return <p className="text-sm text-destructive">{q.error}</p>
  if (!issue) return <Skeleton className="h-80 rounded-xl" />

  const editable = canIssue && issue.status !== 'withdrawn'
  const extra = usesExtra(issue.design)
  const chosen = items.find((it) => it.id === chosenId) ?? shown[0] ?? null
  const expired = issue.validUntil && issue.validUntil < todayIso()
  const small = isCardSize(issue.design.size)

  const replace = (data) => { q.setData({ ...q.data, ...data }); if (isCert) sig.reload() }
  const run = async (fn, okText) => {
    setBusy(true)
    const r = await fn()
    setBusy(false)
    if (!r.success) { toast.error(r.message); return null }
    if (okText) toast.success(typeof okText === 'function' ? okText(r.data) : okText)
    return r.data
  }
  const replaceItem = (item) => replace({ items: items.map((it) => (it.id === item.id ? item : it)) })

  // a certificate is printed / downloaded only once the Principal has signed it (step 54)
  const waitingSign = isCert && !issue.signing?.complete
  const WAIT_TEXT = 'Waiting for the signature: a certificate is printed once it is signed'
  const printCards = (list) => {
    if (waitingSign) { toast.error(WAIT_TEXT); return }
    const cards = list.filter((it) => it.status === 'issued').map((it) => ({ key: it.id, data: cardData(issue, it) }))
    if (!cards.length) { toast.error('Nothing to print: withdrawn cards are not printed'); return }
    printJob.print(<CardPrint design={issue.design} cards={cards} />)
  }
  const download = async (it, format) => {
    if (waitingSign) { toast.error(WAIT_TEXT); return }
    const r = await exporter.download(issue.design, cardData(issue, it), format, `${issue.title} - ${it.data?.name ?? it.code}`)
    if (!r.success) toast.error(r.message)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={withCampus('/portal/cards/issued')} className="mb-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3" /> Issued</Link>
          <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
            {issue.title}
            {issue.status === 'withdrawn' ? <Badge variant="destructive">Withdrawn</Badge> : expired ? <Badge variant="secondary">Expired</Badge> : <Badge variant="outline" className="border-emerald-500/50 text-emerald-700 dark:text-emerald-400">In force</Badge>}
          </h2>
          <p className="text-xs text-muted-foreground">
            {KINDS[issue.kind]} · {issue.audience === 'staff' ? 'Staff' : 'Students'} · issued {dmy(issue.issueDate)}{issue.issuedBy ? ` by ${issue.issuedBy}` : ''}
            {issue.validUntil ? ` · valid until ${dmy(issue.validUntil)}` : ''} · {issue.people} {issue.people === 1 ? 'person' : 'people'}{issue.withdrawn ? ` (${issue.withdrawn} withdrawn)` : ''}
          </p>
          {issue.status === 'withdrawn' && issue.withdrawnReason && <p className="mt-1 text-xs text-destructive">Reason: {issue.withdrawnReason}</p>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" onClick={() => printCards(shown)} disabled={printJob.printing || waitingSign} title={waitingSign ? WAIT_TEXT : undefined}><Printer /> Print {needle ? `these ${shown.length}` : 'all'}</Button>
          {editable && (
            <>
              <Button size="sm" variant="outline" onClick={() => setDialog('edit')}><Pencil /> Title / dates</Button>
              <Button size="sm" variant="outline" onClick={() => setDialog('reissue')}><RefreshCw /> Re-issue</Button>
              <Button size="sm" variant="outline" className="text-destructive" onClick={() => setDialog('withdraw')}><XCircle /> Withdraw all</Button>
            </>
          )}
        </div>
      </div>

      {isCert && sig.data && (
        <SigningBar
          signing={sig.data}
          lines={sig.data.slots.map((l) => ({ ...l, id: l.slot, label: l.slot === 'principal' ? 'Principal (Campus Admin)' : l.title }))}
          what={() => `these certificates (${issue.title}, ${issue.people} ${issue.people === 1 ? 'person' : 'people'})`}
          campusId={campusId}
          autoOpen={autoSign}
          onAutoOpened={() => { const next = new URLSearchParams(params); next.delete('sign'); setParams(next, { replace: true }) }}
          done={sig.data.complete}
          closed={issue.status === 'withdrawn' ? 'This issue is withdrawn: nothing to sign.' : null}
          note={sig.data.complete
            ? 'Signed: the certificates reach the students and print with the signature and their QR check. Changing the title, a person\'s own line or re-issuing cancels the signature.'
            : 'Not signed yet: the certificates reach the students and can be printed only once the Principal (or the Super Admin) has signed.'}
          onSign={async (line, signerUserId) => {
            const r = await signIssueService(campusId, issueId, line.slot, signerUserId)
            if (r.success) sig.setData(r.data)
            return r
          }}
          onWithdraw={async (id) => {
            const r = await withdrawSignatureService(campusId, id)
            if (r.success) sig.setData(r.data.certificate)
            return r
          }}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="rounded-xl border bg-card">
          <div className="border-b p-2">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input className="h-8 pl-7" placeholder="Name, class, GR No, card number" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
          <div className="max-h-[65vh] overflow-y-auto">
            {!shown.length && <p className="p-3 text-sm text-muted-foreground">Nobody found.</p>}
            {shown.map((it) => (
              <div key={it.id} className={`flex flex-wrap items-center gap-2 border-b px-3 py-2 last:border-b-0 ${chosen?.id === it.id ? 'bg-primary/5' : ''}`}>
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setChosenId(it.id)}>
                  <span className={`block truncate text-sm font-medium ${it.status === 'withdrawn' ? 'text-muted-foreground line-through' : ''}`}>{it.data?.name ?? '—'}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[it.data?.class_name && classLabelText(it.data.class_name, it.data.section), it.data?.gr_no && `GR ${it.data.gr_no}`, it.data?.role, `No. ${it.code}`, it.extraText].filter(Boolean).join(' · ')}
                  </span>
                </button>
                {it.status === 'withdrawn' && <Badge variant="secondary" title={it.withdrawnReason ?? ''}>Withdrawn</Badge>}
                <div className="flex gap-0.5">
                  <Button size="icon-sm" variant="ghost" title="Download picture (PNG)" disabled={exporter.busy} onClick={() => download(it, 'png')}><Download /></Button>
                  <Button size="icon-sm" variant="ghost" title="Download PDF" disabled={exporter.busy} onClick={() => download(it, 'pdf')}><FileDown /></Button>
                  <Button size="icon-sm" variant="ghost" title="Print this one" disabled={it.status !== 'issued'} onClick={() => printCards([it])}><Printer /></Button>
                  {editable && extra && <Button size="icon-sm" variant="ghost" title="Change their own line" onClick={() => setDialog({ item: it, mode: 'line' })}><Pencil /></Button>}
                  {editable && (it.status === 'issued'
                    ? <Button size="icon-sm" variant="ghost" className="text-destructive" title="Withdraw this card" onClick={() => setDialog({ item: it, mode: 'withdraw' })}><XCircle /></Button>
                    : <Button size="icon-sm" variant="ghost" title="Give it back" disabled={busy} onClick={async () => {
                      const d = await run(() => updateItemService(campusId, issue.id, it.id, { status: 'issued' }), 'Given back')
                      if (d) replaceItem(d.item)
                    }}><Undo2 /></Button>)}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2 lg:sticky lg:top-4 lg:self-start">
          {chosen && (
            <div className="rounded-xl border bg-card p-3">
              <p className="mb-2 truncate text-xs font-medium text-muted-foreground">{chosen.data?.name} · No. {chosen.code}</p>
              <div className="flex justify-center rounded-lg bg-muted/40 p-3">
                <CardThumb design={issue.design} data={cardData(issue, chosen)} box={small ? 150 : 320} sides={small ? 'both' : 'front'} />
              </div>
            </div>
          )}
          <p className="px-1 text-xs text-muted-foreground">
            {small ? 'Cards print several to an A4 page with light cut lines; with a back side, print on both sides (flip on the long edge).' : 'Each certificate prints on its own page.'}
            {' '}Everyone can also download their own from the portal (My cards &amp; certificates).
          </p>
        </div>
      </div>

      {dialog === 'edit' && <EditDialog open onOpenChange={(v) => !v && setDialog(null)} issue={issue} busy={busy} onSave={async (body) => {
        const d = await run(() => updateIssueService(campusId, issue.id, body), 'Saved')
        if (d) { replace(d); setDialog(null) }
      }} />}

      {(dialog === 'withdraw' || dialog?.mode === 'withdraw') && <ReasonDialog
        open
        onOpenChange={(v) => !v && setDialog(null)}
        title={dialog === 'withdraw' ? 'Withdraw every card of this issue?' : `Withdraw ${dialog?.item?.data?.name ?? 'this card'}'s card?`}
        text={dialog === 'withdraw'
          ? 'Nobody can download them any more and the QR check says "withdrawn". This cannot be undone for the whole issue (single cards can be given back).'
          : 'They can no longer download it and the QR check says "withdrawn". You can give it back later.'}
        busy={busy}
        onConfirm={async (reason) => {
          if (dialog === 'withdraw') {
            const d = await run(() => withdrawIssueService(campusId, issue.id, reason), 'Withdrawn')
            if (d) { replace(d); setDialog(null) }
          } else {
            const d = await run(() => updateItemService(campusId, issue.id, dialog.item.id, { status: 'withdrawn', reason }), 'Withdrawn')
            if (d) { replaceItem(d.item); setDialog(null) }
          }
        }}
      />}

      {dialog?.mode === 'line' && <LineDialog open item={dialog?.item} onOpenChange={(v) => !v && setDialog(null)} busy={busy} onSave={async (text) => {
        const d = await run(() => updateItemService(campusId, issue.id, dialog.item.id, { extraText: text }), 'Saved')
        if (d) { replaceItem(d.item); setDialog(null) }
      }} />}

      <Dialog open={dialog === 'reissue'} onOpenChange={(v) => !v && setDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Re-issue with the latest design and details?</DialogTitle>
            <DialogDescription>
              Everyone&apos;s card is made again from the template as it is now, with their current details (photo, class, …).
              Card numbers stay the same, so QR codes already printed keep working. People who have left keep their old details.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>Cancel</Button>
            <Button disabled={busy} onClick={async () => {
              const d = await run(() => reissueService(campusId, issue.id), (x) => `Re-issued: ${x.refreshed} updated${x.kept ? `, ${x.kept} kept as they were (no longer here)` : ''}`)
              if (d) { replace({ issue: d.issue, items: d.items }); setDialog(null) }
            }}><RefreshCw /> Re-issue</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {printJob.portal}
      {exporter.portal}
    </div>
  )
}

function EditDialog({ open, onOpenChange, issue, busy, onSave }) {
  const [form, setForm] = useState({ title: issue.title, validUntil: issue.validUntil ?? '' })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{hasValidity(issue.kind) ? 'Title and validity' : 'Title'}</DialogTitle>
          <DialogDescription>Changes show at once on every card of this issue.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="ed-title">Title</Label>
          <Input id="ed-title" value={form.title} maxLength={150} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
        </div>
        {hasValidity(issue.kind) && (
          <div className="grid gap-1.5">
            <Label htmlFor="ed-until">Valid until (empty = no end)</Label>
            <Input id="ed-until" type="date" min={issue.issueDate} value={form.validUntil} onChange={(e) => setForm((f) => ({ ...f, validUntil: e.target.value }))} />
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={busy || !form.title.trim()} onClick={() => onSave(hasValidity(issue.kind) ? { title: form.title.trim(), validUntil: form.validUntil || null } : { title: form.title.trim() })}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ReasonDialog({ open, onOpenChange, title, text, busy, onConfirm }) {
  const [reason, setReason] = useState('')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{text}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="wd-reason">Reason (optional)</Label>
          <Input id="wd-reason" value={reason} maxLength={255} placeholder="e.g. Left the school, card lost" onChange={(e) => setReason(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="destructive" disabled={busy} onClick={() => onConfirm(reason.trim() || null)}>Withdraw</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function LineDialog({ open, item, onOpenChange, busy, onSave }) {
  const [text, setText] = useState(item?.extraText ?? '')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{item?.data?.name}: their own line</DialogTitle>
          <DialogDescription>The {'{extra}'} text on the design (position, reason, event …).</DialogDescription>
        </DialogHeader>
        <Input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} autoFocus />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={busy} onClick={() => onSave(text)}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
