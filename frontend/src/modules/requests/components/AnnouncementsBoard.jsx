import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, ChevronRight, Megaphone, Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { myNoticesService } from '../services/requests.service'
import { fmtDay } from '../utils/requestFormat'
import NoticeCard from './NoticeCard'
import { NOTICES_CHANGED } from './NoticeAlerts'

const EVERY = 6000 // the next announcement after 6 seconds
const MAX = 10

const metaOf = (n) => [fmtDay(n.startsOn), n.className && `class ${n.className}`, n.campusName && n.campusName !== 'All campuses' && n.campusName].filter(Boolean).join(' · ')
const firstLine = (text) => String(text ?? '').split('\n').find((l) => l.trim())?.trim() ?? ''

// Home: the person's live announcements as ONE slim banner (user's choice, Dec 2026): one at a
// time, the next every 6 seconds (stops while the mouse / keyboard is on it, or the person prefers
// less motion), arrows and "1 of 3", important ones in amber; click = the full message.
// Hidden when there are none.
export default function AnnouncementsBoard() {
  const q = useFeeQuery('my-notices-board', () => myNoticesService())
  const { reload } = q
  useEffect(() => {
    window.addEventListener(NOTICES_CHANGED, reload)
    return () => window.removeEventListener(NOTICES_CHANGED, reload)
  }, [reload])
  const list = (q.data?.notices ?? []).slice(0, MAX)
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [open, setOpen] = useState(null) // the notice being read
  const count = list.length
  const at = count ? index % count : 0
  const step = useCallback((d) => setIndex((i) => (i + d + count) % Math.max(count, 1)), [count])

  useEffect(() => {
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (count < 2 || paused || open || calm) return undefined
    const t = setInterval(() => step(1), EVERY)
    return () => clearInterval(t)
  }, [count, paused, open, step])

  if (!count) return null
  const n = list[at]
  const line = firstLine(n.body)

  return (
    <>
      <section
        aria-label="Announcements" aria-roledescription="carousel"
        onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
        className={cn('flex items-center gap-2 overflow-hidden rounded-2xl border bg-card py-1.5 pl-1.5 pr-2 shadow-sm',
          n.important ? 'border-amber-300 bg-amber-50/70 dark:border-amber-700 dark:bg-amber-950/25' : 'border-border')}>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: 'linear-gradient(120deg, #3b3f98, #0ea5e9)' }}>
          <Megaphone className="size-4" />
        </span>
        <button key={n.id} type="button" onClick={() => setOpen(n)} title="Read the full announcement" aria-live={paused ? 'polite' : 'off'}
          className="flex min-w-0 flex-1 animate-in items-center gap-2 text-left fade-in slide-in-from-bottom-1 duration-300">
          {n.important && <Star className="size-4 shrink-0 fill-amber-400 text-amber-500" aria-label="Important" />}
          <span className="min-w-0 truncate text-sm">
            <span className="font-semibold" dir="auto">{n.title}</span>
            {line && <span className="text-muted-foreground" dir="auto"> — {line}</span>}
          </span>
          <span className="hidden shrink-0 text-[11px] text-muted-foreground md:inline">{metaOf(n)}</span>
        </button>
        {count > 1 && (
          <div className="flex shrink-0 items-center">
            <Button type="button" size="icon-sm" variant="ghost" onClick={() => step(-1)} aria-label="Previous announcement"><ChevronLeft className="size-4" /></Button>
            <span className="min-w-9 text-center text-[11px] tabular-nums text-muted-foreground">{at + 1}/{count}</span>
            <Button type="button" size="icon-sm" variant="ghost" onClick={() => step(1)} aria-label="Next announcement"><ChevronRight className="size-4" /></Button>
          </div>
        )}
        <Link to="/portal/announcements" className="hidden shrink-0 pl-1 text-xs text-primary hover:underline sm:inline">All</Link>
      </section>

      <Dialog open={Boolean(open)} onOpenChange={(v) => !v && setOpen(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Megaphone className="size-4" />Announcement</DialogTitle></DialogHeader>
          {open && <NoticeCard notice={open} />}
          <Link to="/portal/announcements" className="text-xs text-primary hover:underline" onClick={() => setOpen(null)}>All announcements</Link>
        </DialogContent>
      </Dialog>
    </>
  )
}
