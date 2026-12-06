import { useOutletContext } from 'react-router'
import { CalendarDays, CheckCircle2, Clock, FileText, MapPin, Phone, Wallet } from 'lucide-react'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { publicAdmissionsService } from '../../services/website.service'
import { Container, Failed, Loading, PageHeader, PageTitle, Paragraphs, SectionTitle } from '../SiteParts'
import { className, niceDate, niceTime, rupees, telHref, weekday } from '../siteUtils'

// Admissions: how it works, the open entry test(s) from Examination → Entry tests (date, time,
// venue, fee, classes), the steps and the documents to bring.
export default function AdmissionsPage() {
  const { site } = useOutletContext()
  const q = useFeeQuery('public-admissions', () => publicAdmissionsService())
  if (q.loading) return <Loading />
  if (q.error || !q.data) return <Failed />
  const { content, contact, tests } = q.data
  const school = site?.content?.general?.schoolName

  return (
    <>
      <PageTitle title="Admissions" school={school} />
      <PageHeader eyebrow="Admissions" title={tests.length ? 'Admissions are open' : 'Joining the school'} text={tests.length ? 'Register for the entry test at the school office.' : 'Admission is given on merit through an entry test.'} />

      <section className="py-16 sm:py-20">
        <Container className="grid gap-12 lg:grid-cols-[1.3fr_1fr]">
          <div>
            {content.intro && <Paragraphs text={content.intro} className="text-lg leading-relaxed text-slate-700" />}

            <div className="mt-10">
              <h2 className="mb-5 text-2xl font-bold text-[#1c1f52]">{tests.length ? 'Entry test' : 'Next entry test'}</h2>
              {tests.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-slate-600">
                  The date of the next entry test has not been announced yet. Please check the announcements or call the school office.
                </div>
              ) : (
                <div className="space-y-5">
                  {tests.map((t) => (
                    <article key={t.id} className="overflow-hidden rounded-2xl border border-[#3b3f98]/20 bg-white shadow-lg shadow-[#3b3f98]/5">
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#3b3f98] to-sky-500 px-6 py-4 text-white">
                        <h3 className="text-lg font-bold">{t.name}</h3>
                        {t.campusName && <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">{t.campusName}</span>}
                      </div>
                      <div className="grid gap-4 p-6 sm:grid-cols-2">
                        <Fact icon={<CalendarDays className="size-5" />} label="Date" value={t.date ? `${weekday(t.date)}, ${niceDate(t.date)}` : 'To be announced'} />
                        <Fact icon={<Clock className="size-5" />} label="Time" value={t.time ? niceTime(t.time) : 'To be announced'} />
                        <Fact icon={<MapPin className="size-5" />} label="Venue" value={t.venue || 'The school'} />
                        <Fact icon={<Wallet className="size-5" />} label="Test fee" value={t.fee ? rupees(t.fee) : 'No fee'} />
                      </div>
                      {t.classes.length > 0 && (
                        <div className="border-t border-slate-100 px-6 py-4">
                          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Admission in classes</p>
                          <div className="flex flex-wrap gap-2">
                            {t.classes.map((c) => <span key={c.id} className="rounded-lg bg-[#3b3f98]/8 px-3 py-1 text-sm font-semibold text-[#3b3f98] ring-1 ring-[#3b3f98]/15">{className(c.name)}</span>)}
                          </div>
                        </div>
                      )}
                      {t.instructions && (
                        <div className="border-t border-slate-100 px-6 py-4 text-sm text-slate-600">
                          <Paragraphs text={t.instructions} />
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>

            {content.steps.length > 0 && (
              <div className="mt-14">
                <SectionTitle title="How admission works" />
                <ol className="relative space-y-6 border-l-2 border-[#3b3f98]/15 pl-8">
                  {content.steps.map((s, i) => (
                    <li key={s} className="relative">
                      <span className="absolute -left-[45px] flex size-8 items-center justify-center rounded-full bg-[#3b3f98] text-sm font-bold text-white ring-4 ring-white">{i + 1}</span>
                      <p className="pt-1 text-base text-slate-700">{s}</p>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
            {content.documents.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
                <h2 className="flex items-center gap-2 text-lg font-bold text-[#1c1f52]"><FileText className="size-5 text-[#3b3f98]" />Documents to bring</h2>
                <ul className="mt-4 space-y-2.5">
                  {content.documents.map((d) => (
                    <li key={d} className="flex gap-2.5 text-sm text-slate-700"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />{d}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="rounded-2xl bg-[#24275f] p-6 text-white">
              <h2 className="text-lg font-bold">Questions?</h2>
              <p className="mt-1 text-sm text-slate-300">The school office will be happy to help.</p>
              <div className="mt-4 space-y-2 text-sm">
                {contact.phones.map((p) => <a key={p} href={telHref(p)} className="flex items-center gap-2 font-semibold hover:text-sky-300"><Phone className="size-4 text-sky-300" />{p}</a>)}
                {contact.address && <p className="flex gap-2 text-slate-300"><MapPin className="mt-0.5 size-4 shrink-0 text-sky-300" />{contact.address}</p>}
                {contact.officeHours && <p className="flex gap-2 text-slate-300"><Clock className="mt-0.5 size-4 shrink-0 text-sky-300" />{contact.officeHours}</p>}
              </div>
            </div>
          </aside>
        </Container>
      </section>
    </>
  )
}

function Fact({ icon, label, value }) {
  return (
    <div className="flex gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#3b3f98]/10 text-[#3b3f98]">{icon}</span>
      <span>
        <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</span>
        <span className="font-semibold text-slate-800">{value}</span>
      </span>
    </div>
  )
}
