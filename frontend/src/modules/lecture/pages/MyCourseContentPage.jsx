import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, BookOpen, Download, FileText } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { assetUrl } from '@/lib/assetUrl'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import PdfReader from '../components/PdfReader'
import { usePdfDoc } from '../hooks/usePdfDoc'
import { myMaterialsService, myMaterialService } from '../services/lecture.service'
import { pagesText, shortDate } from '../utils/lectureFormat'

// Student: the course content (books / notes) of their own class, by subject and chapter.
export default function MyCourseContentPage() {
  const { materialId } = useParams()
  return materialId ? <MyMaterial id={materialId} /> : <MyList />
}

function MyList() {
  const q = useFeeQuery('my-course-content', () => myMaterialsService({}))
  const [subject, setSubject] = useState('all')
  const materials = q.data?.materials ?? []
  const subjects = [...new Map(materials.map((m) => [m.subject.id, m.subject])).values()].sort((a, b) => a.name.localeCompare(b.name))
  const shown = materials.filter((m) => subject === 'all' || String(m.subject.id) === subject)
  const groups = subjects.filter((s) => shown.some((m) => m.subject.id === s.id))

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Course content</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">Books and notes your teachers shared with your class</p>
      </div>
      {q.loading ? <Skeleton className="h-64 w-full rounded-2xl" />
        : q.error ? <p className="text-sm text-destructive">{q.error}</p>
          : !materials.length ? <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">Nothing shared with your class yet.</div>
            : (
              <>
                {subjects.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {[{ id: 'all', name: 'All subjects' }, ...subjects].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSubject(String(s.id))}
                        className={cn('rounded-full border px-3 py-1 text-sm', subject === String(s.id) ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-muted')}
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                )}
                {groups.map((s) => (
                  <section key={s.id} className="space-y-2">
                    <h2 className="text-sm font-semibold">{s.name}</h2>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {shown.filter((m) => m.subject.id === s.id).map((m) => (
                        <div key={m.id} className="flex flex-col rounded-xl border border-border bg-card p-3">
                          <Link to={`/portal/my-course-content/${m.id}`} className="flex items-start gap-3">
                            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-950/40"><FileText className="size-5" /></div>
                            <div className="min-w-0">
                              <p className="line-clamp-2 text-sm font-semibold hover:underline">{m.title}</p>
                              <p className="text-xs text-muted-foreground">{m.teacher?.name ?? ''}{m.pageCount ? ` · ${m.pageCount} pages` : ''} · {shortDate(m.createdAt)}</p>
                            </div>
                          </Link>
                          {m.description && <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{m.description}</p>}
                          {m.chapters?.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {m.chapters.slice(0, 8).map((c) => (
                                <Link key={c.id} to={`/portal/my-course-content/${m.id}?page=${c.startPage}`} className="rounded border border-border px-1.5 py-0.5 text-[11px] hover:border-primary">
                                  {c.number}. {c.title}
                                </Link>
                              ))}
                              {m.chapters.length > 8 && <span className="text-[11px] text-muted-foreground">+{m.chapters.length - 8} more</span>}
                            </div>
                          )}
                          <div className="mt-auto pt-3">
                            <Button size="sm" variant="outline" className="w-full" nativeButton={false} render={<Link to={`/portal/my-course-content/${m.id}`} />}><BookOpen className="size-4" /> Read</Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </>
            )}
    </div>
  )
}

function MyMaterial({ id }) {
  const q = useFeeQuery(`my-course-content|${id}`, () => myMaterialService(id))
  const m = q.data?.material ?? null
  const pdf = usePdfDoc(m?.file.url ?? null)
  const [params] = useSearchParams()
  const start = Number(params.get('page')) || 1
  if (q.loading) return <Skeleton className="h-[75vh] w-full rounded-2xl" />
  if (q.error || !m) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-destructive">{q.error ?? 'Not found'}</p>
        <Button variant="outline" nativeButton={false} render={<Link to="/portal/my-course-content" />}><ArrowLeft className="size-4" /> Course content</Button>
      </div>
    )
  }
  return (
    <div className="flex h-[calc(100vh-7rem)] min-h-[480px] flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <Button size="icon-sm" variant="ghost" nativeButton={false} render={<Link to="/portal/my-course-content" />} title="Course content"><ArrowLeft className="size-4" /></Button>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold tracking-tight">{m.title}</h1>
            <p className="text-sm text-muted-foreground">
              {m.subject.name}{m.teacher ? ` · ${m.teacher.name}` : ''}{m.chapters?.length ? ` · ${m.chapters.length} chapters` : ''}
              {m.chapters?.length ? '' : m.pageCount ? ` · ${pagesText(1, m.pageCount)}` : ''}
            </p>
          </div>
        </div>
        <Button variant="outline" nativeButton={false} render={<a href={assetUrl(m.file.url)} download={m.file.name || `${m.title}.pdf`} />}><Download className="size-4" /> Download</Button>
      </div>
      {pdf.error
        ? <p className="rounded-xl border border-destructive/40 p-4 text-sm text-destructive">{pdf.error}</p>
        : <PdfReader key={m.file.url} doc={pdf.doc} chapters={m.chapters} startPage={start} className="flex-1" />}
    </div>
  )
}
