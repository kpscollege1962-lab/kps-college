import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Megaphone, Star } from 'lucide-react'
import { shortDay } from './siteUtils'

const SPEED = 55 // pixels per second

// Home page: the announcements sliding from LEFT to RIGHT in a strip under the header. The list
// is repeated enough times to fill the width, and two equal halves make the loop seamless. The
// strip stops under the mouse (or keyboard focus) so a title can be read and clicked.
export default function AnnouncementTicker({ announcements }) {
  const boxRef = useRef(null)
  const unitRef = useRef(null)
  const [size, setSize] = useState({ box: 0, unit: 0 })

  useLayoutEffect(() => {
    const measure = () => setSize({ box: boxRef.current?.clientWidth ?? 0, unit: unitRef.current?.scrollWidth ?? 0 })
    measure()
    const ro = new ResizeObserver(measure)
    if (boxRef.current) ro.observe(boxRef.current)
    return () => ro.disconnect()
  }, [announcements])

  if (!announcements?.length) return null
  const copies = size.unit ? Math.max(1, Math.ceil(size.box / size.unit)) : 1
  const half = size.unit * copies
  const units = Array.from({ length: copies * 2 }, (_, i) => i)

  return (
    <div className="kps-ticker relative flex items-stretch border-b border-[#3b3f98]/15 bg-gradient-to-r from-[#eef0fb] via-white to-[#e9f6fd]">
      <Link
        to="/announcements"
        className="relative z-10 flex shrink-0 items-center gap-2 bg-[#3b3f98] py-2.5 pl-4 pr-5 text-sm font-semibold text-white [clip-path:polygon(0_0,100%_0,calc(100%-10px)_100%,0_100%)] sm:pl-6"
      >
        <Megaphone className="size-4" />
        <span className="hidden sm:inline">Announcements</span>
      </Link>
      <div ref={boxRef} className="relative min-w-0 flex-1 overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-[#eef0fb] to-transparent" />
        <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-[#e9f6fd] to-transparent" />
        <div className="kps-ticker-track h-full" style={{ '--kps-ticker-duration': `${Math.max(12, half / SPEED)}s` }}>
          {units.map((u) => (
            <ul
              key={u}
              ref={u === 0 ? unitRef : undefined}
              aria-hidden={u > 0 || undefined}
              className="flex h-full shrink-0 items-center"
            >
              {announcements.map((a) => (
                <li key={a.id} className="flex items-center">
                  <Link
                    to={`/announcements#a-${a.id}`}
                    tabIndex={u > 0 ? -1 : undefined}
                    className="group flex items-center gap-2 whitespace-nowrap px-5 py-2.5 text-sm text-slate-700"
                  >
                    {a.isPinned
                      ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800"><Star className="size-3 fill-current" />Important</span>
                      : <span className="rounded-full bg-[#3b3f98]/10 px-2 py-0.5 text-[11px] font-semibold text-[#3b3f98]">{shortDay(a.startsOn)}</span>}
                    <span className="font-medium group-hover:text-[#3b3f98] group-hover:underline">{a.title}</span>
                    {a.campusName && <span className="text-xs text-slate-500">· {a.campusName}</span>}
                  </Link>
                  <span aria-hidden className="size-1.5 rounded-full bg-sky-400/70" />
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </div>
  )
}
