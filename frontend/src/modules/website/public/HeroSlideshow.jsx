import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

const EVERY = 6500 // ms per picture

// Home page background: the gallery pictures marked "Show in the home slideshow", one after
// another (cross-fade with a slow zoom). No pictures = a calm school-colour background.
export default function HeroSlideshow({ slides, children }) {
  const [index, setIndex] = useState(0)
  const count = slides?.length ?? 0
  const current = count ? index % count : 0

  useEffect(() => {
    if (count < 2) return undefined
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce) return undefined
    const t = setInterval(() => setIndex((i) => i + 1), EVERY)
    return () => clearInterval(t)
  }, [count])

  return (
    <section className="relative isolate overflow-hidden bg-[#1c1f52]">
      {count > 0 ? slides.map((s, i) => (
        <div key={s.id} aria-hidden className={cn('absolute inset-0 transition-opacity duration-[1400ms]', i === current ? 'opacity-100' : 'opacity-0')}>
          <img src={s.url} alt="" className={cn('h-full w-full object-cover', i === current && 'kps-kenburns')} />
        </div>
      )) : (
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(50rem_30rem_at_90%_0%,rgba(14,165,233,0.55),transparent),radial-gradient(40rem_30rem_at_0%_100%,rgba(99,102,241,0.6),transparent)]">
          <img src="/kps-logo.png" alt="" className="absolute -right-16 top-1/2 hidden w-[30rem] -translate-y-1/2 opacity-[0.12] md:block invert mix-blend-screen" />
        </div>
      )}
      {/* text stays readable on any picture */}
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-[#15184a]/95 via-[#1c1f52]/75 to-[#1c1f52]/20" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#15184a]/70 to-transparent" />

      <div className="relative">{children}</div>

      {count > 1 && (
        <div className="absolute bottom-24 right-4 z-10 flex gap-1.5 sm:right-8 md:bottom-28">
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Picture ${i + 1}${s.caption ? `: ${s.caption}` : ''}`}
              className={cn('h-1.5 rounded-full transition-all', i === current ? 'w-7 bg-white' : 'w-3 bg-white/45 hover:bg-white/70')}
            />
          ))}
        </div>
      )}
      {count > 0 && slides[current]?.caption && (
        <p className="absolute bottom-24 left-4 z-10 hidden max-w-sm truncate text-xs text-white/70 sm:left-8 md:bottom-28 md:block">{slides[current].caption}</p>
      )}
    </section>
  )
}
