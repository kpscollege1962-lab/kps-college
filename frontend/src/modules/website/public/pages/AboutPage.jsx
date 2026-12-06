import { Link, useOutletContext } from 'react-router'
import { ArrowRight, Eye, Quote, Target } from 'lucide-react'
import { Container, Failed, Loading, PageHeader, PageTitle, Paragraphs, SectionTitle } from '../SiteParts'
import { useHashScroll } from '../useHashScroll'

// About: introduction, history, vision and mission, values, the principal's message.
export default function AboutPage() {
  const { site, loading, error } = useOutletContext()
  useHashScroll(Boolean(site))
  if (loading) return <Loading />
  if (error || !site) return <Failed />
  const { general, about, principal } = site.content

  return (
    <>
      <PageTitle title="About us" school={general.schoolName} />
      <PageHeader eyebrow="About us" title={general.schoolName} text={general.tagline} />

      <section className="py-16 sm:py-20">
        <Container className="grid gap-12 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-10 text-base leading-relaxed text-slate-700">
            {about.intro && <Paragraphs text={about.intro} className="text-lg text-slate-800" />}
            {about.history && (
              <div>
                <h2 className="mb-3 text-2xl font-bold text-[#1c1f52]">Our story</h2>
                <Paragraphs text={about.history} />
              </div>
            )}
          </div>
          <div className="space-y-5">
            {about.vision && <InfoCard icon={<Eye className="size-5" />} title="Our vision" text={about.vision} />}
            {about.mission && <InfoCard icon={<Target className="size-5" />} title="Our mission" text={about.mission} />}
            {about.values.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
                <h3 className="font-bold text-[#1c1f52]">What we value</h3>
                <div className="mt-4 flex flex-wrap gap-2">
                  {about.values.map((v) => <span key={v} className="rounded-full bg-white px-3.5 py-1.5 text-sm font-medium text-[#3b3f98] ring-1 ring-[#3b3f98]/20">{v}</span>)}
                </div>
              </div>
            )}
          </div>
        </Container>
      </section>

      {principal.message && (
        <section id="principal" className="scroll-mt-20 bg-slate-50 py-16 sm:py-20">
          <Container>
            <SectionTitle eyebrow="A word from the head of school" title={`${principal.designation || 'Principal'}'s message`} />
            <div className="grid items-start gap-10 md:grid-cols-[16rem_1fr]">
              <div className="text-center md:text-left">
                {principal.photoUrl
                  ? <img src={principal.photoUrl} alt={principal.name || ''} className="mx-auto aspect-[4/5] w-56 rounded-3xl object-cover shadow-xl shadow-[#1c1f52]/15 md:mx-0 md:w-full" />
                  : <div className="mx-auto flex aspect-[4/5] w-56 items-center justify-center rounded-3xl bg-gradient-to-br from-[#3b3f98] to-sky-500 md:mx-0 md:w-full"><img src="/kps-logo.png" alt="" className="w-28 opacity-90" /></div>}
                {principal.name && <p className="mt-4 text-lg font-bold text-[#1c1f52]">{principal.name}</p>}
                <p className="text-sm text-slate-500">{principal.designation || 'Principal'}</p>
              </div>
              <div className="relative rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-200 sm:p-10">
                <Quote aria-hidden className="absolute -top-5 left-8 size-10 rounded-full bg-[#3b3f98] p-2 text-white" />
                <Paragraphs text={principal.message} className="text-base leading-relaxed text-slate-700" />
              </div>
            </div>
          </Container>
        </section>
      )}

      <section className="py-16">
        <Container className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#24275f] px-8 py-10 text-white">
          <p className="text-xl font-bold">Come and see the school for yourself.</p>
          <div className="flex flex-wrap gap-3">
            <Link to="/admissions" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#24275f] hover:bg-sky-50">Admissions <ArrowRight className="size-4" /></Link>
            <Link to="/contact" className="inline-flex items-center gap-2 rounded-xl border border-white/40 px-5 py-2.5 text-sm font-semibold hover:bg-white/10">Campuses & contact</Link>
          </div>
        </Container>
      </section>
    </>
  )
}

function InfoCard({ icon, title, text }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl bg-[#3b3f98]/10 text-[#3b3f98]">{icon}</span>
        <h3 className="font-bold text-[#1c1f52]">{title}</h3>
      </div>
      <Paragraphs text={text} className="mt-3 text-sm leading-relaxed text-slate-600" />
    </div>
  )
}
