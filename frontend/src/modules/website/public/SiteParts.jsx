import { useEffect } from 'react'
import { cn } from '@/lib/utils'

// Building blocks shared by the public website's pages.

export function Container({ className, children }) {
  return <div className={cn('mx-auto max-w-7xl px-4 sm:px-6', className)}>{children}</div>
}

// The coloured band at the top of every page except Home.
export function PageHeader({ eyebrow, title, text }) {
  return (
    <section className="relative overflow-hidden bg-[#24275f] text-white">
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(40rem_20rem_at_85%_-10%,rgba(14,165,233,0.45),transparent),radial-gradient(30rem_18rem_at_0%_120%,rgba(99,102,241,0.5),transparent)]" />
      <img aria-hidden src="/kps-logo.png" alt="" className="pointer-events-none absolute -right-10 top-1/2 hidden w-72 -translate-y-1/2 opacity-[0.12] md:block invert mix-blend-screen" />
      <Container className="relative py-14 sm:py-16">
        {eyebrow && <p className="text-sm font-semibold uppercase tracking-[0.2em] text-sky-300">{eyebrow}</p>}
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">{title}</h1>
        {text && <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-200 sm:text-lg">{text}</p>}
      </Container>
    </section>
  )
}

export function SectionTitle({ eyebrow, title, text, center, light }) {
  return (
    <div className={cn('mb-10', center && 'mx-auto max-w-2xl text-center')}>
      {eyebrow && <p className={cn('text-sm font-semibold uppercase tracking-[0.2em]', light ? 'text-sky-300' : 'text-sky-600')}>{eyebrow}</p>}
      <h2 className={cn('mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl', light ? 'text-white' : 'text-[#1c1f52]')}>{title}</h2>
      {text && <p className={cn('mt-3 text-base leading-relaxed', light ? 'text-slate-300' : 'text-slate-600')}>{text}</p>}
    </div>
  )
}

// Paragraphs as typed (blank line = new paragraph).
export function Paragraphs({ text, className }) {
  const parts = String(text ?? '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  return (
    <div className={cn('space-y-4', className)}>
      {parts.map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
    </div>
  )
}

export function Loading() {
  return (
    <Container className="py-24">
      <div className="mx-auto h-2 w-48 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full w-1/3 animate-pulse rounded-full bg-[#3b3f98]/40" />
      </div>
    </Container>
  )
}

export function Failed({ children }) {
  return (
    <Container className="py-24 text-center">
      <p className="text-lg font-semibold text-slate-800">Sorry, this page could not be loaded.</p>
      <p className="mt-1 text-sm text-slate-500">{children ?? 'Please check your internet connection and try again.'}</p>
    </Container>
  )
}

// The browser tab title of a page.
export function PageTitle({ title, school }) {
  useEffect(() => {
    document.title = [title, school || 'Khyber Public School And College'].filter(Boolean).join(' · ')
  }, [title, school])
  return null
}
