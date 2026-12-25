import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, PenLine } from 'lucide-react'
import { myWaitingService } from '../services/signatures.service'
import { KIND_TEXT, WAITING_CHANGED } from '../utils/waiting'

// Home: what waits for the signed-in person's signature, issue or approval (step 54). Hidden when
// nothing waits.
export default function WaitingCard() {
  const [items, setItems] = useState([])
  useEffect(() => {
    let alive = true
    const load = () => myWaitingService().then((r) => { if (alive && r.success) setItems(r.data?.items ?? []) })
    load()
    window.addEventListener(WAITING_CHANGED, load)
    return () => { alive = false; window.removeEventListener(WAITING_CHANGED, load) }
  }, [])
  if (!items.length) return null
  return (
    <section className="rounded-2xl border border-amber-300 bg-amber-50/60 p-3 dark:border-amber-800 dark:bg-amber-950/20">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold"><PenLine className="size-4" />Waiting for you ({items.length})</h2>
      <ul className="divide-y divide-amber-200/70 dark:divide-amber-900/50">
        {items.slice(0, 8).map((i) => (
          <li key={i.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5 text-sm">
            <span className="rounded-full bg-amber-200/70 px-2 py-0.5 text-[11px] font-medium text-amber-900 dark:bg-amber-900/50 dark:text-amber-100">{KIND_TEXT[i.kind]}</span>
            <span className="min-w-0 flex-1">
              <span className="font-medium">{i.title}</span>
              <span className="text-xs text-muted-foreground"> · {i.campusName}{i.text ? ` · ${i.text}` : ''}</span>
            </span>
            <Link to={i.link} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">Open <ArrowRight className="size-3" /></Link>
          </li>
        ))}
      </ul>
      {items.length > 8 && <p className="mt-1 text-xs text-muted-foreground">and {items.length - 8} more</p>}
    </section>
  )
}
