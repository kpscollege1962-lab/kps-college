import { useCallback, useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { useNavigate } from 'react-router'
import { ArrowRight, PenLine, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { playNoticeChime } from '@/modules/requests/utils/noticeChime'
import { myWaitingService } from '../services/signatures.service'
import { KIND_TEXT, WAITING_CHANGED } from '../utils/waiting'

const EVERY = 2 * 60 * 1000 // look again every two minutes
const keyOf = (userId) => `kps.waitingSeen.${userId}`
const readSeen = (userId) => {
  try { return new Set(JSON.parse(localStorage.getItem(keyOf(userId)) || '[]')) } catch { return new Set() }
}
const writeSeen = (userId, set) => {
  try { localStorage.setItem(keyOf(userId), JSON.stringify([...set].slice(-400))) } catch { /* private mode */ }
}

// DMCs / certificates that wait for the signed-in person's signature, issue or approval (step 54)
// pop up with a chime, one card at a time (like announcements). Seen ones are remembered per person
// in this browser; they stay on Home until they are done.
export default function WaitingAlerts() {
  const userId = useSelector((s) => s.auth?.user?.id)
  const navigate = useNavigate()
  const [queue, setQueue] = useState([])
  const [index, setIndex] = useState(0)
  const shownRef = useRef(new Set())

  const check = useCallback(async () => {
    if (!userId || document.visibilityState === 'hidden') return
    const r = await myWaitingService()
    if (!r.success) return
    const seen = readSeen(userId)
    const fresh = (r.data?.items ?? []).filter((i) => !seen.has(i.key) && !shownRef.current.has(i.key))
    window.dispatchEvent(new Event(WAITING_CHANGED))
    if (!fresh.length) return
    fresh.forEach((i) => shownRef.current.add(i.key))
    setQueue((q) => [...q, ...fresh])
    playNoticeChime(fresh.some((i) => i.kind === 'approve'))
  }, [userId])

  useEffect(() => {
    if (!userId) return undefined
    const first = setTimeout(check, 2500) // after the announcements
    const timer = setInterval(check, EVERY)
    const onVisible = () => { if (document.visibilityState === 'visible') check() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearTimeout(first); clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [userId, check])

  const markSeen = (list) => {
    const seen = readSeen(userId)
    list.forEach((i) => seen.add(i.key))
    writeSeen(userId, seen)
  }
  const next = () => {
    markSeen([queue[index]])
    if (index + 1 < queue.length) setIndex(index + 1)
    else { setQueue([]); setIndex(0) }
  }
  const open = () => {
    const item = queue[index]
    markSeen(queue)
    setQueue([]); setIndex(0)
    navigate(item.link)
  }
  const closeAll = () => { markSeen(queue); setQueue([]); setIndex(0) }

  const item = queue[index]
  if (!item) return null
  const more = queue.length - index - 1
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-3 z-[59] flex justify-center sm:inset-x-auto sm:bottom-5 sm:left-5 sm:justify-start lg:left-72">
      <div key={item.key} role="alertdialog" aria-live="assertive" aria-label={KIND_TEXT[item.kind]}
        className={cn('pointer-events-auto relative w-full max-w-[380px] overflow-hidden rounded-2xl border border-white/30 bg-popover text-popover-foreground backdrop-blur-xl shadow-[0_18px_50px_-12px_rgba(36,39,95,0.45)]',
          'animate-in fade-in slide-in-from-left-8 zoom-in-95 duration-300')}>
        <div className="flex items-center gap-3 px-4 py-3 text-white" style={{ background: 'linear-gradient(120deg, #1c1f52 0%, #3b3f98 60%, #0ea5e9 100%)' }}>
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/40"><PenLine className="size-4" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sky-100">{KIND_TEXT[item.kind] ?? 'Waiting for you'}</p>
            <p className="text-[11px] text-white/75">{item.campusName}{queue.length > 1 ? ` · ${index + 1} of ${queue.length}` : ''}</p>
          </div>
          <button type="button" onClick={closeAll} title="Close" className="rounded-full p-1 text-white/80 hover:bg-white/15 hover:text-white"><X className="size-4" /></button>
        </div>
        <div className="space-y-2 px-4 pb-4 pt-3">
          <h3 className="text-sm font-semibold leading-snug">{item.title}</h3>
          {item.text && <p className="text-xs text-muted-foreground">{item.text}</p>}
          <div className="flex items-center gap-2 pt-1">
            <button type="button" onClick={next} className="text-xs font-medium text-muted-foreground hover:underline">{more > 0 ? `Later · next (${more})` : 'Later'}</button>
            <button type="button" onClick={open}
              className="ml-auto inline-flex items-center gap-1 rounded-lg px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-110"
              style={{ background: 'linear-gradient(120deg, #3b3f98, #0ea5e9)' }}>
              Open <ArrowRight className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
