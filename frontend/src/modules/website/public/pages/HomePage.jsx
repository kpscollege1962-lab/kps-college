import { Link, useOutletContext } from 'react-router'
import {
  ArrowRight, Award, BookOpenCheck, Building2, CalendarCheck, ClipboardCheck, GraduationCap, HeartHandshake, Images,
  MapPin, Phone, Quote, ShieldCheck, Sparkles, Users,
} from 'lucide-react'
import AnnouncementTicker from '../AnnouncementTicker'
import HeroSlideshow from '../HeroSlideshow'
import { Container, Failed, Loading, PageTitle, Paragraphs, SectionTitle } from '../SiteParts'
import { hideTileOnError, telHref } from '../siteUtils'
import CampusCard from '../CampusCard'

const HIGHLIGHT_ICONS = [GraduationCap, ClipboardCheck, ShieldCheck, Users, Award, BookOpenCheck, HeartHandshake, Sparkles]
const NUMBER_ICONS = { students: GraduationCap, staff: Users, campuses: Building2 }
// wide-screen columns by how many items a row has (Tailwind needs whole class names)
const MD_COLS = { 1: 'md:grid-cols-1', 2: 'md:grid-cols-2', 3: 'md:grid-cols-3', 4: 'md:grid-cols-4' }

// The website's first page: announcements strip, slideshow, numbers, why KPS, about + principal,
// campuses, latest pictures, admissions.
export default function HomePage() {
  const { site, loading, error } = useOutletContext()
  if (loading) return <Loading />
  if (error || !site) return <Failed />
  const { general, about, principal } = site.content
  const numbers = [
    ...site.numbers.map((n) => ({ ...n, icon: NUMBER_ICONS[n.key] ?? Users, value: n.value.toLocaleString('en-PK') })),
    ...(general.established ? [{ key: 'est', label: 'Serving since', value: general.established, icon: CalendarCheck }] : []),
  ]
  // gallery preview: one big picture + four small ones (a full block), else a plain row
  const mosaic = site.latestPhotos.length >= 5
  const previewPhotos = mosaic ? site.latestPhotos.slice(0, 5) : site.latestPhotos

  return (
    <>
      <PageTitle title={null} school={general.schoolName} />
      <AnnouncementTicker announcements={site.announcements} />

      <HeroSlideshow slides={site.slides}>
        <Container className="pb-36 pt-20 sm:pt-28 md:pb-44">
          <div className="kps-rise max-w-2xl text-white">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium tracking-wide text-sky-200 backdrop-blur">
              <MapPin className="size-3.5" />
              {site.content.contact.address || 'Swat'}{general.established ? ` · Since ${general.established}` : ''}
            </p>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-6xl">{general.heroTitle || general.schoolName}</h1>
            {general.tagline && <p className="mt-3 text-lg font-semibold text-sky-300 sm:text-xl">{general.tagline}</p>}
            {general.heroText && <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-200 sm:text-lg">{general.heroText}</p>}
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/admissions" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#24275f] shadow-lg shadow-black/20 transition hover:bg-sky-50">
                Admissions {site.openTests > 0 && <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] font-bold text-white">Open</span>}
                <ArrowRight className="size-4" />
              </Link>
              <Link to="/contact" className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20">
                Visit us
              </Link>
            </div>
          </div>
        </Container>
      </HeroSlideshow>

      {/* numbers card over the bottom of the slideshow */}
      {numbers.length > 0 && (
        <Container className="relative z-10 -mt-20 md:-mt-24">
          <div className={`grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-slate-200 shadow-xl shadow-[#1c1f52]/10 ring-1 ring-slate-200 ${MD_COLS[numbers.length] ?? 'md:grid-cols-4'}`}>
            {numbers.map((n, i) => (
              <div key={n.key} className={`flex items-center gap-3 bg-white px-5 py-6 sm:px-6 ${numbers.length % 2 && i === numbers.length - 1 ? 'col-span-2 md:col-span-1' : ''}`}>
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#3b3f98]/10 text-[#3b3f98]"><n.icon className="size-5" /></span>
                <span>
                  <span className="block text-2xl font-extrabold tabular-nums text-[#1c1f52] sm:text-3xl">{n.value}</span>
                  <span className="text-xs font-medium text-slate-500 sm:text-sm">{n.label}</span>
                </span>
              </div>
            ))}
          </div>
        </Container>
      )}

      {general.highlights.length > 0 && (
        <section className="py-20">
          <Container>
            <SectionTitle eyebrow={`Why ${general.shortName || 'us'}`} title="A school parents can trust" center />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {general.highlights.map((h, i) => {
                const Icon = HIGHLIGHT_ICONS[i % HIGHLIGHT_ICONS.length]
                return (
                  <div key={h.title} className="group rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-1 hover:border-[#3b3f98]/30 hover:shadow-xl hover:shadow-[#3b3f98]/10">
                    <span className="flex size-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#3b3f98] to-sky-500 text-white shadow-md shadow-[#3b3f98]/25"><Icon className="size-6" /></span>
                    <h3 className="mt-5 text-lg font-bold text-[#1c1f52]">{h.title}</h3>
                    {h.text && <p className="mt-2 text-sm leading-relaxed text-slate-600">{h.text}</p>}
                  </div>
                )
              })}
            </div>
          </Container>
        </section>
      )}

      <section className="bg-slate-50 py-20">
        <Container className={principal.message ? 'grid items-start gap-12 lg:grid-cols-2' : ''}>
          <div>
            <SectionTitle eyebrow="About the school" title={`Welcome to ${general.shortName || general.schoolName}`} />
            <Paragraphs text={about.intro} className="text-base leading-relaxed text-slate-700" />
            {about.values.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-2">
                {about.values.map((v) => <span key={v} className="rounded-full border border-[#3b3f98]/20 bg-white px-3.5 py-1.5 text-sm font-medium text-[#3b3f98]">{v}</span>)}
              </div>
            )}
            <Link to="/about" className="mt-8 inline-flex items-center gap-1.5 text-sm font-semibold text-[#3b3f98] hover:underline">Read more about us <ArrowRight className="size-4" /></Link>
          </div>
          {principal.message && (
            <figure className="relative rounded-3xl bg-gradient-to-br from-[#24275f] to-[#3b3f98] p-8 text-white shadow-2xl shadow-[#24275f]/25 sm:p-10">
              <Quote aria-hidden className="absolute right-8 top-8 size-14 text-white/10" />
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-sky-300">{principal.designation || 'Principal'}&apos;s message</p>
              <blockquote className="mt-4 line-clamp-[10] text-base leading-relaxed text-slate-100">
                <Paragraphs text={principal.message} />
              </blockquote>
              <figcaption className="mt-6 flex items-center gap-3">
                {principal.photoUrl
                  ? <img src={principal.photoUrl} alt="" className="size-14 rounded-full object-cover ring-2 ring-white/40" />
                  : <span className="flex size-14 items-center justify-center rounded-full bg-white/15 text-lg font-bold">{(principal.name || 'P').replace(/^(Mr|Miss|Mrs|Dr)\.?\s+/i, '').charAt(0)}</span>}
                <span>
                  {principal.name && <span className="block font-semibold">{principal.name}</span>}
                  <span className="text-sm text-sky-200">{principal.designation || 'Principal'}</span>
                </span>
              </figcaption>
              <Link to="/about#principal" className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-sky-200 hover:text-white">Full message <ArrowRight className="size-4" /></Link>
            </figure>
          )}
        </Container>
      </section>

      {site.campuses.length > 0 && (
        <section className="py-20">
          <Container>
            <SectionTitle eyebrow="Our campuses" title="Close to home, one school" center />
            <div className={`grid gap-6 ${site.campuses.length > 1 ? 'md:grid-cols-2' : 'mx-auto max-w-xl'}`}>
              {site.campuses.map((c) => <CampusCard key={c.id} campus={c} />)}
            </div>
          </Container>
        </section>
      )}

      {site.latestPhotos.length > 0 && (
        <section className="bg-slate-50 py-20">
          <Container>
            <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
              <SectionTitle eyebrow="Gallery" title="Life at school" />
              <Link to="/gallery" className="mb-10 inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:border-[#3b3f98] hover:text-[#3b3f98]">
                <Images className="size-4" /> See all pictures
              </Link>
            </div>
            <div className={`grid grid-cols-2 gap-3 ${mosaic ? 'md:grid-cols-4' : MD_COLS[previewPhotos.length]}`}>
              {previewPhotos.map((p, i) => (
                <Link
                  key={p.id}
                  to={`/gallery?album=${encodeURIComponent(p.album)}`}
                  data-tile
                  className={`group relative overflow-hidden rounded-2xl bg-slate-200 ${mosaic && i === 0 ? 'col-span-2 row-span-2' : ''} ${!mosaic && previewPhotos.length % 2 && i === previewPhotos.length - 1 ? 'col-span-2 md:col-span-1' : ''}`}
                >
                  <img src={p.url} alt={p.caption ?? ''} loading="lazy" onError={hideTileOnError} className="aspect-square h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 text-xs font-medium text-white opacity-0 transition group-hover:opacity-100">
                    {p.caption || p.album}
                  </span>
                </Link>
              ))}
            </div>
          </Container>
        </section>
      )}

      <section className="py-20">
        <Container>
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#24275f] via-[#3b3f98] to-sky-600 px-6 py-12 text-white shadow-2xl shadow-[#3b3f98]/30 sm:px-12">
            <img aria-hidden src="/kps-logo.png" alt="" className="pointer-events-none absolute -right-12 -top-12 w-64 opacity-[0.14] invert mix-blend-screen" />
            <div className="relative flex flex-wrap items-center justify-between gap-6">
              <div className="max-w-xl">
                <p className="text-sm font-semibold uppercase tracking-[0.2em] text-sky-200">Admissions</p>
                <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
                  {site.openTests > 0 ? 'Admissions are open' : 'Want your child to join us?'}
                </h2>
                <p className="mt-3 text-slate-100">
                  {site.openTests > 0 ? 'See the entry test date, the fee and the classes, and what to bring.' : 'See how admission works and what documents are needed, or call the school office.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link to="/admissions" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#24275f] hover:bg-sky-50">
                  Admission details <ArrowRight className="size-4" />
                </Link>
                {site.content.contact.phones[0] && (
                  <a href={telHref(site.content.contact.phones[0])} className="inline-flex items-center gap-2 rounded-xl border border-white/40 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10">
                    <Phone className="size-4" /> {site.content.contact.phones[0]}
                  </a>
                )}
              </div>
            </div>
          </div>
        </Container>
      </section>
    </>
  )
}
