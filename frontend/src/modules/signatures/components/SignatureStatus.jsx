import { Link } from 'react-router'
import { Check, FileSignature, PenLine, TriangleAlert } from 'lucide-react'

// What a document's signature lines print (step 66): Manual = empty lines signed by hand;
// Digital = each line's saved signature (✓ name) or "no saved signature" (prints empty).
// lines = [{ id, label, signed: { name } | null, missing, holderNames }], `waiting` = shown while
// nothing prints yet (results not published), settingsLink = Campus settings (who may change it).
export default function SignatureStatus({ mode, lines, noStamp, waiting, settingsLink }) {
  const digital = mode === 'digital'
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border bg-card px-3 py-2 text-xs">
      <span className="inline-flex items-center gap-1.5 font-semibold">
        {digital ? <FileSignature className="size-3.5" /> : <PenLine className="size-3.5" />}
        Signatures: {digital ? 'Digital' : 'Manual (signed by hand)'}
      </span>
      {digital && waiting && <span className="text-muted-foreground">{waiting}</span>}
      {digital && !waiting && lines.map((l) => (
        <span key={l.id} className={l.signed ? 'text-muted-foreground' : 'text-amber-700 dark:text-amber-400'}>
          {l.signed
            ? <><Check className="mr-0.5 inline size-3 text-emerald-600" />{l.label}: {l.signed.name}</>
            : <><TriangleAlert className="mr-0.5 inline size-3" />{l.label}: {l.holderNames?.length ? `${l.holderNames.join(', ')} has no saved signature` : 'nobody has this role'}</>}
        </span>
      ))}
      {digital && !waiting && noStamp && <span className="text-amber-700 dark:text-amber-400">no school stamp</span>}
      {settingsLink && <Link to={settingsLink} className="ml-auto text-primary hover:underline">Change in Campus settings</Link>}
    </div>
  )
}
