import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { BadgeCheck, Clock, PenLine, Undo2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { mySignatureService } from '../services/signatures.service'

const when = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '')

// Who signs a document and who still has to (step 52): DMCs of a class (Results & DMCs) or an
// issue of certificates (Issued). `what` = what is signed ("the DMCs of 8th, all sections"),
// `closed` = why signing is not open yet (results not published …), `doneText` = what the
// signatures change on the prints.
export default function SigningBar({ signing, what, closed, doneText, onSign, onWithdraw }) {
  const [asking, setAsking] = useState(null) // slot being signed
  const [busy, setBusy] = useState(false)
  if (!signing) return null
  const waiting = signing.slots.filter((s) => !s.signed).map((s) => s.title)

  const run = async (fn) => {
    setBusy(true)
    const r = await fn()
    setBusy(false)
    if (!r.success) { toast.error(r.message); return false }
    return true
  }

  return (
    <div className={cn('rounded-2xl border px-3 py-2 text-sm',
      signing.complete ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/20' : 'border-border bg-card')}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="flex items-center gap-1.5 font-medium">
          {signing.complete ? <BadgeCheck className="size-4 text-emerald-600" /> : <PenLine className="size-4 text-muted-foreground" />}
          Digital signatures
        </span>
        {signing.slots.map((s) => (
          <span key={s.slot} className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{s.title}:</span>
            {s.signed ? (
              <>
                <img src={s.signed.image} alt="" className="h-7 max-w-24 rounded bg-white object-contain" />
                {s.signed.stamp && <img src={s.signed.stamp} alt="School stamp" title="School stamp" className="size-7 rounded bg-white object-contain" />}
                <span className="text-xs">{s.signed.name} · {when(s.signed.at)}</span>
                {s.signed.mine && (
                  <Button type="button" size="xs" variant="ghost" disabled={busy} title="Take my signature back"
                    onClick={async () => { if (await run(() => onWithdraw(s.signed.id))) toast.success('Signature taken back') }}>
                    <Undo2 className="size-3" />
                  </Button>
                )}
              </>
            ) : s.canSign && !closed ? (
              <Button type="button" size="xs" onClick={() => setAsking(s.slot)}><PenLine className="mr-1 size-3" />Sign</Button>
            ) : (
              <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
                <Clock className="size-3" />Not signed{s.holders === 0 ? ` (no ${s.title} account at this campus)` : ''}
              </span>
            )}
          </span>
        ))}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {closed || (signing.complete ? doneText : `Waiting for: ${waiting.join(', ')}. Until then the lines print empty and there is no QR check.`)}
      </p>
      {asking && (
        <SignDialog
          slot={signing.slots.find((s) => s.slot === asking)}
          what={what}
          hasSignature={signing.hasMySignature}
          hasStamp={signing.hasCampusStamp}
          onClose={() => setAsking(null)}
          onSign={async () => {
            if (await run(() => onSign(asking))) { toast.success('Signed'); setAsking(null) }
          }}
          busy={busy}
        />
      )}
    </div>
  )
}

function SignDialog({ slot, what, hasSignature, hasStamp, onClose, onSign, busy }) {
  const [image, setImage] = useState(null)
  useEffect(() => {
    if (!hasSignature) return undefined
    let alive = true
    mySignatureService().then((r) => { if (alive && r.success) setImage(r.data.image) })
    return () => { alive = false }
  }, [hasSignature])
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Sign as {slot.title}</DialogTitle>
          <DialogDescription>You sign {what}. Check them first: your signature and the date are kept with what you signed.</DialogDescription>
        </DialogHeader>
        {hasSignature ? (
          <div className="flex h-24 items-center justify-center rounded-lg border bg-white">
            {image ? <img src={image} alt="My signature" className="max-h-20 max-w-full object-contain" /> : <span className="text-xs text-gray-500">…</span>}
          </div>
        ) : (
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            You have no signature yet. Add it in <Link to="/portal/account" className="font-medium underline">Settings → My signature</Link>, then sign here.
          </p>
        )}
        {slot.slot === 'principal' && hasSignature && (
          <p className="text-xs text-muted-foreground">
            {hasStamp ? 'The school stamp of this campus is printed next to your signature.' : (
              <>No school stamp for this campus yet: the signature prints without it. Add it in <Link to="/portal/account" className="font-medium underline">Settings → My signature</Link> first if it should be there.</>
            )}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={busy || !hasSignature} onClick={onSign}>{busy ? 'Signing…' : 'Sign'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
