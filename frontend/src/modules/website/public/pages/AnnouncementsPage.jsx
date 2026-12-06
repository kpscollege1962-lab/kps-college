import { Link, useOutletContext } from 'react-router'
import { ArrowRight, Megaphone, Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { publicAnnouncementsService } from '../../services/website.service'
import { Container, Failed, Loading, PageHeader, PageTitle, Paragraphs } from '../SiteParts'
import { isInternal, niceDate } from '../siteUtils'
import { useHashScroll } from '../useHashScroll'

// Announcements: the current ones (important first), then the earlier ones of the last year.
// Each has an anchor (#a-<id>) so the home page strip can link to it.
export default function AnnouncementsPage() {
  const { site } = useOutletContext()
  const q = useFeeQuery('public-announcements', () => publicAnnouncementsService())
  useHashScroll(Boolean(q.data))
  if (q.loading) return <Loading />
  if (q.error || !q.data) return <Failed />
  const { current, earlier } = q.data

  return (
    <>
      <PageTitle title="Announcements" school={site?.content?.general?.schoolName} />
      <PageHeader eyebrow="News" title="Announcements" text="Notices for parents and students from the school office." />
      <section className="py-12 sm:py-16">
        <Container className="max-w-4xl">
          {current.length === 0 && earlier.length === 0 && (
            <div className="flex flex-col items-center gap-3 py-16 text-center text-slate-500">
              <Megaphone className="size-10 text-slate-300" />
              There are no announcements right now.
            </div>
          )}
          {current.length > 0 && (
            <div className="space-y-5">
              {current.map((a) => <AnnouncementCard key={a.id} a={a} />)}
            </div>
          )}
          {earlier.length > 0 && (
            <div className="mt-14">
              <h2 className="mb-5 text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">Earlier announcements</h2>
              <div className="space-y-4">
                {earlier.map((a) => <AnnouncementCard key={a.id} a={a} past />)}
              </div>
            </div>
          )}
        </Container>
      </section>
    </>
  )
}

function AnnouncementCard({ a, past }) {
  const linkClass = 'mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#3b3f98] hover:underline'
  return (
    <article
      id={`a-${a.id}`}
      className={cn(
        'scroll-mt-24 rounded-2xl border bg-white p-6 target:ring-2 target:ring-[#3b3f98]/40',
        a.isPinned && !past ? 'border-amber-300 bg-amber-50/40 shadow-lg shadow-amber-500/10' : 'border-slate-200',
        past && 'opacity-80',
      )}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {a.isPinned && !past && <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 font-semibold text-amber-800"><Star className="size-3 fill-current" />Important</span>}
        <span className="font-medium text-slate-500">{niceDate(a.startsOn)}</span>
        {a.campusName && <span className="rounded-full bg-[#3b3f98]/10 px-2.5 py-1 font-semibold text-[#3b3f98]">{a.campusName}</span>}
      </div>
      <h3 className="mt-2 text-xl font-bold text-[#1c1f52]">{a.title}</h3>
      {a.body && <Paragraphs text={a.body} className="mt-2 text-[15px] leading-relaxed text-slate-700" />}
      {a.linkUrl && (isInternal(a.linkUrl)
        ? <Link to={a.linkUrl} className={linkClass}>{a.linkLabel || 'Read more'} <ArrowRight className="size-4" /></Link>
        : <a href={a.linkUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>{a.linkLabel || 'Read more'} <ArrowRight className="size-4" /></a>)}
    </article>
  )
}
