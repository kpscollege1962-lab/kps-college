import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { BadgeCheck, Clock, PenLine, Undo2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { mySignatureService, signatureOptionsService } from '../services/signatures.service'

const when = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '')
// the lines the school stamp goes beside
const STAMP_SLOTS = ['exam_controller', 'principal']
const plainName = (n) => String(n ?? '').replace(/^(Mr\.|Miss)\s+/i, '').trim().toLowerCase()

// Who signs a document and who still has to (steps 52–54): the DMCs of a class (Results & DMCs:
// a form master line per section + the Controller) or an issue of certificates (Principal).
// `lines` = [{ id, label, slot, sectionId?, signed, holders, holderNames, canSign, canWithdraw }],
// `what(line)` = what is signed, `closed` = why signing is not open, `note` = the line under the
// lines, `campusId` = for the Super Admin's list of signatures, `children` = actions (Issue …).
export default function SigningBar({ signing, lines, what, closed, note, done, campusId, onSign, onWithdraw, autoOpen = false, onAutoOpened, children }) {
  const [asking, setAsking] = useState(null) // the line being signed
  const [busy, setBusy] = useState(false)
  // opened from "Sign it now": the first line the person may sign
  const firstOpen = autoOpen && !closed ? lines.find((l) => l.canSign) : null
  useEffect(() => {
    if (!firstOpen) return
    setAsking(firstOpen) // eslint-disable-line react-hooks/set-state-in-effect
    onAutoOpened?.()
  }, [firstOpen?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!signing) return null

  const run = async (fn) => {
    setBusy(true)
    const r = await fn()
    setBusy(false)
    if (!r.success) { toast.error(r.message); return false }
    return true
  }

  return (
    <div className={cn('rounded-2xl border px-3 py-2 text-sm',
      done ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/20' : 'border-border bg-card')}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="flex items-center gap-1.5 font-medium">
          {done ? <BadgeCheck className="size-4 text-emerald-600" /> : <PenLine className="size-4 text-muted-foreground" />}
          Digital signatures
        </span>
        {lines.map((l) => (
          <span key={l.id} className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{l.label}:</span>
            {l.signed ? (
              <>
                <img src={l.signed.image} alt="" className="h-7 max-w-24 rounded bg-white object-contain" />
                {l.signed.stamp && <img src={l.signed.stamp} alt="School stamp" title="School stamp" className="size-7 rounded bg-white object-contain" />}
                <span className="text-xs">
                  {l.signed.name}{l.signed.appliedBy ? ' (by the Super Admin)' : ''} · {when(l.signed.at)}
                </span>
                {l.canWithdraw && (
                  <Button type="button" size="xs" variant="ghost" disabled={busy} title={l.signed.mine ? 'Take my signature back' : 'Take this signature back'}
                    onClick={async () => { if (await run(() => onWithdraw(l.signed.id))) toast.success('Signature taken back') }}>
                    <Undo2 className="size-3" />
                  </Button>
                )}
              </>
            ) : l.canSign && !closed ? (
              <Button type="button" size="xs" onClick={() => setAsking(l)}><PenLine className="mr-1 size-3" />Sign</Button>
            ) : (
              <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
                <Clock className="size-3" />Not signed{l.holders === 0 ? ' (nobody holds this line: the Super Admin signs)' : l.holderNames?.length ? ` (${l.holderNames.join(', ')})` : ''}
              </span>
            )}
          </span>
        ))}
      </div>
      {(closed || note) && <p className="mt-1 text-xs text-muted-foreground">{closed || note}</p>}
      {children && <div className="mt-2 flex flex-wrap items-center gap-2 border-t pt-2">{children}</div>}
      {asking && (
        <SignDialog
          line={asking}
          what={what(asking)}
          isSuper={signing.isSuper}
          campusId={campusId}
          hasSignature={signing.hasMySignature}
          hasStamp={signing.hasCampusStamp}
          onClose={() => setAsking(null)}
          onSign={async (signerUserId) => {
            if (await run(() => onSign(asking, signerUserId))) { toast.success('Signed'); setAsking(null) }
          }}
          busy={busy}
        />
      )}
    </div>
  )
}

function SignDialog({ line, what, isSuper, campusId, hasSignature, hasStamp, onClose, onSign, busy }) {
  const [image, setImage] = useState(null)
  const [options, setOptions] = useState(null) // the Super Admin's choice of signatures
  const [chosen, setChosen] = useState('')

  useEffect(() => {
    let alive = true
    if (isSuper) {
      signatureOptionsService(campusId).then((r) => {
        if (!alive) return
        const list = r.success ? r.data.options : []
        setOptions(list)
        // the line's own signer first, else the Super Admin's own, else the first
        const own = list.find((o) => line.holderNames?.some((n) => plainName(n) === plainName(o.name)))
          ?? list.find((o) => o.roles.includes('Super Admin')) ?? list[0]
        setChosen(own ? String(own.userId) : '')
      })
    } else if (hasSignature) {
      mySignatureService().then((r) => { if (alive && r.success) setImage(r.data.image) })
    }
    return () => { alive = false }
  }, [isSuper, campusId, hasSignature, line])

  const pick = options?.find((o) => String(o.userId) === chosen)
  const ready = isSuper ? Boolean(pick) : Boolean(hasSignature)
  const shown = isSuper ? pick?.image : image

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Sign as {line.label}</DialogTitle>
          <DialogDescription>
            {isSuper
              ? `You sign ${what} with the signature you choose. The QR check page shows that the Super Admin put it on.`
              : `You sign ${what}. Check them first: your signature and the date are kept with what you signed.`}
          </DialogDescription>
        </DialogHeader>
        {isSuper && (
          options === null ? <p className="text-xs text-muted-foreground">Loading the signatures…</p>
            : options.length ? (
              <Select value={chosen} onValueChange={setChosen}>
                <SelectTrigger className="w-full">
                  <SelectValue>{(v) => { const o = options.find((x) => String(x.userId) === v); return o ? `${o.name} · ${o.roles.join(', ')}` : 'Choose a signature' }}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {options.map((o) => (
                    <SelectItem key={o.userId} value={String(o.userId)}>
                      <span className="flex items-center gap-2">
                        <img src={o.image} alt="" className="h-6 w-16 rounded bg-white object-contain" />
                        <span>{o.name}</span>
                        <span className="text-xs text-muted-foreground">{o.roles.join(', ')}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                No saved signatures yet. Add yours in Settings → My signature, or one for an account in Users&apos; profile → the account → Signature.
              </p>
            )
        )}
        {ready ? (
          <div className="flex h-24 items-center justify-center rounded-lg border bg-white">
            {shown ? <img src={shown} alt="Signature" className="max-h-20 max-w-full object-contain" /> : <span className="text-xs text-gray-500">…</span>}
          </div>
        ) : !isSuper && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            You have no signature yet. Add it in <Link to="/portal/account" className="font-medium underline">Settings → My signature</Link>, then sign here.
          </p>
        )}
        {STAMP_SLOTS.includes(line.slot) && ready && (
          <p className="text-xs text-muted-foreground">
            {hasStamp ? 'The school stamp of this campus is printed next to this signature.' : 'No school stamp for this campus yet: the signature prints without it. The Super Admin adds it in Settings → Campus settings; sign after that if it should be there.'}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={busy || !ready} onClick={() => onSign(isSuper ? Number(chosen) : null)}>{busy ? 'Signing…' : 'Sign'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
