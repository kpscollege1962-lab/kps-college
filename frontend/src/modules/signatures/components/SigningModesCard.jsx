import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Check, FileSignature, PenLine, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { saveSigningModesService, signingModesService } from '../services/signatures.service'
import { WAITING_CHANGED } from '../utils/waiting'

const MODES = [
  { key: 'manual', label: 'Manual', icon: PenLine, text: 'Lines print empty, signed by hand' },
  { key: 'digital', label: 'Digital', icon: FileSignature, text: 'Saved signatures print by themselves' },
]

// One line of a document: whose saved signature prints (Digital), or who should have one.
function LineInfo({ line, digital }) {
  if (line.slot === 'form_master') {
    const all = line.sections > 0 && line.signedSections === line.sections
    return (
      <li className="flex flex-wrap items-baseline gap-x-2 text-xs">
        <span className="font-medium">{line.title}</span>
        <span className={cn('text-muted-foreground', digital && !all && 'text-amber-700 dark:text-amber-400')}>
          {line.sections ? `${line.signedSections} of ${line.sections} sections have a form master with a saved signature` : 'No form masters (Period 1 teachers) in the timetable'}
          {digital && line.without.length > 0 && ` · without: ${line.without.join(', ')}`}
        </span>
      </li>
    )
  }
  const names = line.people.map((p) => p.name).join(', ')
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 text-xs">
      <span className="font-medium">{line.title}</span>
      {line.signer
        ? <span className="text-muted-foreground"><Check className="mr-0.5 inline size-3 text-emerald-600" />{line.signer}</span>
        : <span className={cn('text-muted-foreground', digital && 'text-amber-700 dark:text-amber-400')}>
          {line.people.length ? `${names}: no saved signature` : 'Nobody has this role here'}
        </span>}
    </li>
  )
}

// Settings → Campus settings → Signatures (step 66): for each kind of document, Manual (signed by
// hand on paper) or Digital (the saved signatures and the school stamp print by themselves).
// Changing it needs update CampusSettings (Campus Admin, Super Admin); others see it.
export default function SigningModesCard({ campusId, canEdit }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(null)

  useEffect(() => {
    let alive = true
    signingModesService(campusId).then((r) => {
      if (!alive) return
      if (r.success) setData(r.data)
      else setError(r.message)
    })
    return () => { alive = false }
  }, [campusId])

  const choose = async (doc, mode) => {
    if (!canEdit || data?.modes?.[doc] === mode) return
    setBusy(doc)
    const r = await saveSigningModesService(campusId, { [doc]: mode })
    setBusy(null)
    if (!r.success) { toast.error(r.message); return }
    setData(r.data)
    window.dispatchEvent(new Event(WAITING_CHANGED))
    toast.success(mode === 'digital' ? 'Digital: the saved signatures print by themselves' : 'Manual: the lines print empty for signing by hand')
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-6">
      <div>
        <p className="flex items-center gap-2 font-semibold"><FileSignature className="size-4" />Signatures</p>
        <p className="text-xs text-muted-foreground">
          For each kind of document: <b>Manual</b> = the signature lines print empty and are signed by hand, or <b>Digital</b> = each person&apos;s saved signature (Settings → My signature) prints on their line by itself, with the school stamp beside the Principal. Nothing waits for signing: results reach the students when they are published.
        </p>
      </div>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {!data && !error && <Skeleton className="h-40 w-full" />}
      {data && (
        <div className="space-y-3">
          {data.docs.map((d) => {
            const digital = d.mode === 'digital'
            return (
              <div key={d.key} className="rounded-xl border p-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{d.label}</p>
                    <p className="text-xs text-muted-foreground">{d.note}</p>
                  </div>
                  <div role="radiogroup" aria-label={d.label} className="flex gap-1 rounded-lg border p-0.5">
                    {MODES.map((m) => {
                      const on = d.mode === m.key
                      return (
                        <button
                          key={m.key}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          disabled={!canEdit || busy === d.key}
                          title={m.text}
                          onClick={() => choose(d.key, m.key)}
                          className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors',
                            on ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted',
                            !canEdit && 'cursor-default')}
                        >
                          <m.icon className="size-3.5" />{m.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
                <ul className="mt-2 space-y-0.5 border-t pt-2">
                  {d.lines.map((l) => <LineInfo key={l.slot} line={l} digital={digital} />)}
                  {d.receiver && <li className="text-xs text-muted-foreground">Receipts: the signature of whoever received the money (else the Accountant&apos;s)</li>}
                </ul>
              </div>
            )
          })}
          {!data.hasStamp && data.docs.some((d) => d.mode === 'digital') && (
            <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400"><TriangleAlert className="size-3.5" />No school stamp for this campus yet: digital documents print without it.</p>
          )}
          <p className="text-xs text-muted-foreground">A line whose person has no saved signature prints empty. The Super Admin can add a signature for any account: Users&apos; profile → the account → Signature.</p>
        </div>
      )}
    </div>
  )
}
