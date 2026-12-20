import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { toast } from 'sonner'
import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { loansService, renewLoanService } from '../api/library.api'
import { FINE_STATUS, fmtDay, rs } from '../utils/libraryFormat'
import ReturnDialog from '../components/ReturnDialog'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'

const STATES = [['open', 'On loan'], ['overdue', 'Overdue'], ['returned', 'Returned'], ['all', 'All']]

// Loans: every book lent out (on loan / overdue / returned), search by title, borrower or
// accession no.; take back or renew from here too.
export default function LoansPage() {
  const { campusId, canWrite } = useOutletContext()
  const [state, setState] = useState('open')
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  const [stamp, setStamp] = useState(0)
  const [returning, setReturning] = useState(null)
  const params = { state, ...(q ? { q } : {}) }
  const list = useFeeQuery(`${campusId}|lib-loans|${JSON.stringify(params)}|${stamp}`, () => loansService(campusId, params))
  const loans = list.data?.loans ?? []
  const sort = useTableSort(loans, {
    book: (l) => l.book?.title, copy: (l) => l.accessionNo, who: (l) => l.borrower.name, lent: (l) => l.issuedOn, due: (l) => l.dueOn,
    back: (l) => l.returnedOn, fine: (l) => (l.open ? l.fineSoFar : l.fine.amount) || null,
  })
  const renew = async (l) => {
    const r = await renewLoanService(campusId, l.id)
    if (!r.success) { toast.error(r.message); return }
    toast.success(`Renewed: due ${fmtDay(r.data.loan.dueOn)}`)
    setStamp((n) => n + 1)
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1">{STATES.map(([v, l]) => <Button key={v} type="button" size="xs" variant={state === v ? 'default' : 'outline'} onClick={() => setState(v)}>{l}</Button>)}</div>
        <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); setQ(text.trim()) }}>
          <Input className="h-8 w-64" value={text} onChange={(e) => setText(e.target.value)} placeholder="Title, borrower, GR No. or accession no." />
          <Button type="submit" size="icon-sm" variant="ghost"><Search className="size-3.5" /></Button>
        </form>
        <span className="text-xs text-muted-foreground">{loans.length} loan(s)</span>
      </div>
      {list.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {list.error && <Alert variant="destructive"><AlertDescription>{list.error}</AlertDescription></Alert>}
      {list.data && !loans.length && <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">Nothing here.</div>}
      {loans.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border text-left text-xs text-muted-foreground">
              {[['book', 'Book'], ['copy', 'Copy'], ['who', 'Borrower'], ['lent', 'Lent'], ['due', 'Due'], ['back', 'Returned'], ['fine', 'Fine'], ['', '']].map(([k, h], i) => <SortHead key={i} sort={sort} k={k} className="px-3 py-2 font-medium">{h}</SortHead>)}
            </tr></thead>
            <tbody className="divide-y divide-border">
              {sort.rows.map((l) => (
                <tr key={l.id} className={cn(l.overdue && 'bg-red-50/60 dark:bg-red-950/20')}>
                  <td className="px-3 py-2 font-medium" dir="auto">{l.book?.title}</td>
                  <td className="px-3 py-2 font-mono text-xs">#{l.accessionNo}</td>
                  <td className="px-3 py-2">{l.borrower.name}<span className="block text-[11px] text-muted-foreground">{l.borrower.type === 'staff' ? 'Staff' : `Student${l.borrower.grNo ? ` · GR ${l.borrower.grNo}` : ''}`}</span></td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs">{fmtDay(l.issuedOn)}</td>
                  <td className={cn('whitespace-nowrap px-3 py-2 text-xs', l.overdue && 'font-medium text-red-600 dark:text-red-400')}>{fmtDay(l.dueOn)}{l.overdue ? ` · ${l.lateDays}d late` : ''}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs">{l.returnedOn ? `${fmtDay(l.returnedOn)}${l.returnCondition && l.returnCondition !== 'ok' ? ` (${l.returnCondition})` : ''}` : ''}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs">
                    {l.open ? (l.fineSoFar ? <span className="text-red-600 dark:text-red-400">{rs(l.fineSoFar)} so far</span> : '')
                      : l.fine.amount > 0 ? <>{rs(l.fine.amount)} <span className={cn('ml-1 rounded-full px-1.5 py-px text-[10px] font-medium', FINE_STATUS[l.fine.status]?.[1])}>{FINE_STATUS[l.fine.status]?.[0]}</span></> : ''}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {canWrite && l.open && (
                      <>
                        <Button type="button" size="xs" variant="outline" className="mr-1" disabled={l.overdue} onClick={() => renew(l)}>Renew</Button>
                        <Button type="button" size="xs" onClick={() => setReturning(l)}>Take back</Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {returning && <ReturnDialog campusId={campusId} loan={returning} onClose={() => setReturning(null)} onDone={() => { setReturning(null); setStamp((n) => n + 1) }} />}
    </div>
  )
}
