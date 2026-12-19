import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { myLibraryService } from '../api/library.api'
import { FINE_STATUS, fmtDay, rs } from '../utils/libraryFormat'

// Students and staff: the library books they have, due dates, books returned and their fines
// (fines are paid at the library).
export default function MyLibraryPage() {
  const q = useFeeQuery('my-library', () => myLibraryService())
  const d = q.data
  const open = (d?.loans ?? []).filter((l) => l.open)
  const past = (d?.loans ?? []).filter((l) => !l.open)
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My library</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">The library books you have, when they are due back, and any library fine.</p>
      </div>
      {q.loading && <Skeleton className="h-40 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {d && !d.linked && <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">Your account is not linked to a student or staff record.</div>}
      {d?.linked && (
        <>
          {d.unpaidFines > 0 && <div className="rounded-2xl border border-red-300 bg-red-50 p-3 text-sm dark:border-red-900 dark:bg-red-950/30">Library fine to pay: <b>{rs(d.unpaidFines)}</b>. Pay it at the library. Until it is paid you cannot borrow, and a school leaving certificate cannot be issued.</div>}
          <section className="space-y-2">
            <h2 className="text-base font-semibold">Books with me ({open.length})</h2>
            {!open.length && <p className="text-sm text-muted-foreground">No library book with you.</p>}
            <div className="grid gap-2 md:grid-cols-2">
              {open.map((l) => (
                <div key={l.id} className={cn('rounded-2xl border bg-card p-3', l.overdue ? 'border-red-300 dark:border-red-800' : 'border-border')}>
                  <p className="font-medium" dir="auto">{l.book?.title}</p>
                  <p className="text-xs text-muted-foreground">{l.book?.author ? `${l.book.author} · ` : ''}copy #{l.accessionNo} · since {fmtDay(l.issuedOn)}</p>
                  <p className={cn('mt-1 text-sm', l.overdue ? 'font-medium text-red-600 dark:text-red-400' : '')}>
                    Due back {fmtDay(l.dueOn)}{l.overdue ? ` · ${l.lateDays} day(s) late${l.fineSoFar ? ` · fine so far ${rs(l.fineSoFar)}` : ''}` : ''}
                  </p>
                </div>
              ))}
            </div>
          </section>
          {past.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-base font-semibold">Returned</h2>
              <div className="divide-y divide-border rounded-2xl border border-border bg-card text-sm">
                {past.map((l) => (
                  <div key={l.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                    <span className="min-w-0 flex-1" dir="auto">{l.book?.title} <span className="text-xs text-muted-foreground">· {fmtDay(l.issuedOn)} → {fmtDay(l.returnedOn)}</span></span>
                    {l.fine.amount > 0 && <span className="text-xs">{rs(l.fine.amount)} ({l.fine.reason}) <span className={cn('ml-1 rounded-full px-1.5 py-px text-[10px] font-medium', FINE_STATUS[l.fine.status]?.[1])}>{FINE_STATUS[l.fine.status]?.[0]}</span></span>}
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
