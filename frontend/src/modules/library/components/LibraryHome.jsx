import { useNavigate } from 'react-router'
import { BookUp, Library, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { librarySummaryService, loansService } from '../api/library.api'
import { fmtDay } from '../utils/libraryFormat'
import LibrarySummaryTiles from './LibrarySummary'

// Home of the Librarian: this month's library figures, the overdue books, quick buttons.
export default function LibraryHome({ campusId }) {
  const navigate = useNavigate()
  const s = useFeeQuery(`${campusId}|lib-home`, () => librarySummaryService(campusId))
  const overdue = useFeeQuery(`${campusId}|lib-home-overdue`, () => loansService(campusId, { state: 'overdue' }))
  if (s.loading) return <Skeleton className="h-40 w-full rounded-2xl" />
  if (s.error) return <Alert variant="destructive"><AlertDescription>{s.error}</AlertDescription></Alert>
  if (!s.data) return null
  const late = overdue.data?.loans ?? []
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={() => navigate('/portal/library/desk')}><BookUp className="mr-1 size-3.5" />Lend a book</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => navigate('/portal/library/desk')}><RotateCcw className="mr-1 size-3.5" />Take a book back</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => navigate('/portal/library/books')}><Library className="mr-1 size-3.5" />Books & stock</Button>
      </div>
      <LibrarySummaryTiles s={s.data} />
      <section className="rounded-2xl border border-border bg-card">
        <p className="border-b border-border px-3 py-2 text-sm font-semibold">Overdue books ({late.length})</p>
        {!late.length && <p className="px-3 py-4 text-sm text-muted-foreground">No book is late.</p>}
        <div className="divide-y divide-border text-sm">
          {late.slice(0, 12).map((l) => (
            <p key={l.id} className="px-3 py-1.5"><b>{l.borrower.name}</b> · {l.book?.title} #{l.accessionNo} · due {fmtDay(l.dueOn)} <span className="text-red-600 dark:text-red-400">({l.lateDays} day(s) late)</span></p>
          ))}
        </div>
      </section>
    </div>
  )
}
