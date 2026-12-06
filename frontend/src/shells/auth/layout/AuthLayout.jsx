import { Link, Outlet } from 'react-router'
import { ArrowLeft, BookOpenCheck, CalendarCheck, IdCard, Phone, Wallet } from 'lucide-react'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { publicSiteService } from '@/modules/website/services/website.service'
import { assetUrl } from '@/lib/assetUrl'

// Sign-in, forgot / reset password. Wide screens: the school's panel on the left (name, tagline,
// a featured gallery picture when there is one, the website's numbers) and the form on the right,
// both fitting the window (no scrolling). The school's details come from the public website
// (Website → Page content); defaults otherwise. Pages get { site } through the Outlet context.
const FEATURES = [
  { icon: CalendarCheck, text: 'Attendance, timetable and homework' },
  { icon: BookOpenCheck, text: 'Exams, results and course content' },
  { icon: Wallet, text: 'Fee challans, receipts and payslips' },
  { icon: IdCard, text: 'ID cards and certificates' },
]

export default function AuthLayout() {
  const site = useFeeQuery('auth-site', () => publicSiteService())
  const general = site.data?.content?.general ?? {}
  const schoolName = general.schoolName || 'Khyber Public School And College'
  const tagline = general.tagline || 'Knowledge, discipline and character'
  const picture = site.data?.slides?.[0]?.url ?? site.data?.latestPhotos?.[0]?.url ?? null
  const numbers = (site.data?.numbers ?? []).filter((n) => n.value > 0)
  const phone = site.data?.content?.contact?.phones?.[0] ?? ''

  return (
    <div className="flex min-h-dvh bg-background lg:h-dvh lg:overflow-hidden">
      {/* school panel (wide screens) */}
      <aside className="relative hidden w-[44%] max-w-[700px] shrink-0 overflow-hidden bg-[#1c1f52] text-white lg:flex lg:flex-col">
        {picture && <img src={assetUrl(picture)} alt="" className="absolute inset-0 size-full object-cover opacity-30" />}
        <div className="absolute inset-0 bg-[linear-gradient(150deg,rgba(28,31,82,.96)_0%,rgba(59,63,152,.88)_55%,rgba(14,165,233,.78)_100%)]" />
        <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-white/5" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 size-[28rem] rounded-full bg-sky-400/10" />
        <img src="/kps-logo.png" alt="" className="pointer-events-none absolute -bottom-16 -right-16 w-[24rem] opacity-[0.07] invert mix-blend-screen" />

        <div className={`relative flex min-h-0 flex-1 flex-col px-12 py-9 xl:px-14 [@media(max-height:780px)]:py-6`}>
          <Link to="/?view=site" className="flex items-center gap-3 self-start">
            <span className="flex size-12 items-center justify-center rounded-xl bg-white p-1 shadow-lg shadow-black/20">
              <img src="/kps-logo.png" alt="" className="size-full object-contain" />
            </span>
            <span>
              <span className="block text-base font-bold leading-tight">{schoolName}</span>
              <span className="block text-sm text-sky-200">{tagline}</span>
            </span>
          </Link>

          <div className="my-auto max-w-md py-6">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-sky-300">School portal</p>
            <h2 className={`mt-3 text-4xl font-bold leading-[1.15] xl:text-[2.6rem] [@media(max-height:780px)]:text-3xl`}>Everything about school, in one place.</h2>
            <p className="mt-3 text-[15px] text-indigo-100/90">Students, parents, teachers and the office sign in here.</p>
            <ul className={`mt-6 grid gap-2.5 [@media(max-height:780px)]:mt-4 [@media(max-height:780px)]:gap-2 [@media(max-height:680px)]:hidden`}>
              {FEATURES.map((f) => {
                const Icon = f.icon
                return (
                  <li key={f.text} className="flex items-center gap-3 text-sm text-indigo-50">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15"><Icon className="size-4 text-sky-200" /></span>
                    {f.text}
                  </li>
                )
              })}
            </ul>
          </div>

          <div className="flex items-end justify-between gap-6 border-t border-white/15 pt-5">
            {numbers.length > 0 ? (
              <div className="flex gap-8">
                {numbers.map((n) => (
                  <div key={n.key}>
                    <p className="text-2xl font-bold tabular-nums">{n.value.toLocaleString()}</p>
                    <p className="text-xs text-indigo-200">{n.label}</p>
                  </div>
                ))}
              </div>
            ) : <span />}
            <p className="text-right text-xs text-indigo-200/80">© {new Date().getFullYear()} {general.shortName || 'KPS'}</p>
          </div>
        </div>
      </aside>

      {/* the form side */}
      <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#f4f6fd] dark:bg-background">
        {/* soft background: dotted grid fading out, two colour glows, the crest very faint */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(59,63,152,.16)_1px,transparent_1.2px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]" />
        <div className="pointer-events-none absolute -right-32 -top-40 size-[32rem] rounded-full bg-sky-300/30 blur-3xl dark:bg-sky-500/10" />
        <div className="pointer-events-none absolute -bottom-48 -left-32 size-[34rem] rounded-full bg-indigo-400/25 blur-3xl dark:bg-indigo-500/10" />

        <div className="relative flex items-center justify-between gap-3 px-6 py-4">
          <Link to="/?view=site" className="flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1.5 text-sm text-slate-600 shadow-sm ring-1 ring-black/5 backdrop-blur transition-colors hover:text-slate-900 dark:bg-card/70 dark:text-muted-foreground">
            <ArrowLeft className="size-4" /> School website
          </Link>
          {phone && (
            <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 dark:text-muted-foreground">
              <Phone className="size-3.5" /> <span className="hidden sm:inline">Need help?</span> {phone}
            </a>
          )}
        </div>
        <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center px-5 pb-10">
          <Outlet context={{ site: site.data, schoolName, shortName: general.shortName || 'KPS' }} />
        </div>
      </main>
    </div>
  )
}
