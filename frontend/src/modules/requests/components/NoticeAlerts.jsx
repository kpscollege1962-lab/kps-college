import { useCallback, useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { useNavigate } from 'react-router'
import { ArrowRight, Megaphone, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { myNoticesService } from '../services/requests.service'
import { playNoticeChime } from '../utils/noticeChime'
import { fmtDay } from '../utils/requestFormat'

const EVERY = 60 * 1000 // look for new announcements every minute
const keyOf = (userId) => `kps.noticesSeen.${userId}`
const readSeen = (userId) => {
  try { return new Set(JSON.parse(localStorage.getItem(keyOf(userId)) || '[]')) } catch { return new Set() }
}
const writeSeen = (userId, set) => {
  try { localStorage.setItem(keyOf(userId), JSON.stringify([...set].slice(-400))) } catch { /* private mode */ }
}
// tells the Home page's Announcements box to load again
export const NOTICES_CHANGED = 'kps:notices-changed'

// New announcements / notices for the signed-in person pop up (with a chime) when they sign in or
// while they work: one card at a time, "Next" for the others. Seen ones are remembered per person
// in this browser and never pop up again (they stay on Home and the Announcements page). The card
// sits in the bottom-right corner so it never covers a page's buttons.
export default function NoticeAlerts() {
  const userId = useSelector((s) => s.auth?.user?.id)
  const navigate = useNavigate()
  const [queue, setQueue] = useState([])
  const [index, setIndex] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const shownRef = useRef(new Set()) // already in the queue this visit

  const check = useCallback(async () => {
    if (!userId || document.visibilityState === 'hidden') return
    const r = await myNoticesService()
    if (!r.success) return
    const seen = readSeen(userId)
    const unseen = (r.data?.notices ?? []).filter((n) => !seen.has(n.id) && !shownRef.current.has(n.id))
    // the person who posted it never gets a popup for it (it is simply noted as seen)
    const own = unseen.filter((n) => String(n.createdById) === String(userId))
    if (own.length) { own.forEach((n) => seen.add(n.id)); writeSeen(userId, seen) }
    const fresh = unseen.filter((n) => String(n.createdById) !== String(userId))
    if (!fresh.length) return
    fresh.forEach((n) => shownRef.current.add(n.id))
    setQueue((q) => [...q, ...fresh])
    playNoticeChime(fresh.some((n) => n.important))
    window.dispatchEvent(new Event(NOTICES_CHANGED))
  }, [userId])

  useEffect(() => {
    if (!userId) return undefined
    const first = setTimeout(check, 1200) // after the page has settled
    const timer = setInterval(check, EVERY)
    const onVisible = () => { if (document.visibilityState === 'visible') check() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearTimeout(first); clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [userId, check])

  const markSeen = (list) => {
    const seen = readSeen(userId)
    list.forEach((n) => seen.add(n.id))
    writeSeen(userId, seen)
  }
  const close = (after) => {
    setLeaving(true)
    setTimeout(() => { setQueue([]); setIndex(0); setLeaving(false); after?.() }, 180)
  }
  const gotIt = () => {
    markSeen([queue[index]])
    if (index + 1 < queue.length) setIndex(index + 1)
    else close()
  }
  const dismissAll = () => { markSeen(queue); close() }
  const openAll = () => { markSeen(queue); close(() => navigate('/portal/announcements')) }

  const n = queue[index]
  if (!n) return null
  const more = queue.length - index - 1
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-3 z-[60] flex justify-center sm:inset-x-auto sm:bottom-5 sm:right-5 sm:justify-end">
      <div
        key={n.id}
        role="alertdialog" aria-live="assertive" aria-label="New announcement"
        className={cn(
          'pointer-events-auto relative w-full max-w-[390px] overflow-hidden rounded-2xl border border-white/30 bg-popover text-popover-foreground backdrop-blur-xl shadow-[0_18px_50px_-12px_rgba(36,39,95,0.45)]',
          leaving ? 'animate-out fade-out slide-out-to-right-8 duration-200' : 'animate-in fade-in slide-in-from-right-8 zoom-in-95 duration-300',
        )}
      >
        {/* the KPS band with the megaphone */}
        <div className="relative flex items-center gap-3 px-4 py-3 text-white" style={{ background: 'linear-gradient(120deg, #1c1f52 0%, #3b3f98 55%, #0ea5e9 100%)' }}>
          <span className="relative flex size-10 shrink-0 items-center justify-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-white/30" style={{ animationDuration: '1.8s' }} />
            <span className="relative flex size-10 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/40">
              <Megaphone className="size-5" />
            </span>
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sky-100">
              {n.important ? 'Important announcement' : 'New announcement'}
            </p>
            <p className="text-[11px] text-white/75">
              {fmtDay(n.startsOn)}{n.campusName && n.campusName !== 'All campuses' ? ` · ${n.campusName}` : ''}
              {queue.length > 1 ? ` · ${index + 1} of ${queue.length}` : ''}
            </p>
          </div>
          <button type="button" onClick={dismissAll} title="Close" className="rounded-full p-1 text-white/80 hover:bg-white/15 hover:text-white">
            <X className="size-4" />
          </button>
          {n.important && <span className="absolute bottom-0 left-0 h-0.5 w-full bg-amber-400" />}
        </div>

        <div className="space-y-2 px-4 pb-4 pt-3">
          <h3 className="text-base font-semibold leading-snug" dir="auto">{n.title}</h3>
          {n.body && <p className="line-clamp-5 whitespace-pre-line text-sm text-muted-foreground" dir="auto">{n.body}</p>}
          <div className="flex items-center gap-2 pt-1">
            <button type="button" onClick={openAll}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              All announcements <ArrowRight className="size-3" />
            </button>
            <button type="button" onClick={gotIt}
              className="ml-auto rounded-lg px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-110"
              style={{ background: 'linear-gradient(120deg, #3b3f98, #0ea5e9)' }}>
              {more > 0 ? `Next (${more} more)` : 'Got it'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
