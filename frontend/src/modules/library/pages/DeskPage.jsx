import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { toast } from 'sonner'
import { BookUp, RotateCcw, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import PersonPhoto from '@/components/photo/PersonPhoto'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { borrowersService, borrowerService, issueBookService, loansService, renewLoanService } from '../api/library.api'
import { fmtDay, rs } from '../utils/libraryFormat'
import ReturnDialog from '../components/ReturnDialog'

// Desk: find the borrower (student / staff of the campus) → issue a copy by its accession number;
// or take a book back by its accession number. Late returns get their fine by themselves.
export default function DeskPage() {
  const { campusId } = useOutletContext()
  const [text, setText] = useState('')
  const [results, setResults] = useState(null)
  const [who, setWho] = useState(null) // { type, id }
  const [returning, setReturning] = useState(null)
  const [backNo, setBackNo] = useState('')
  const [stamp, setStamp] = useState(0) // a return reloads the borrower panel

  const search = async (e) => {
    e?.preventDefault()
    if (text.trim().length < 2) return
    const r = await borrowersService(campusId, text.trim())
    if (!r.success) { toast.error(r.message); return }
    setResults(r.data.borrowers)
  }
  // quick return: the open loan of this accession number
  const findBack = async (e) => {
    e.preventDefault()
    const no = backNo.trim()
    if (!no) return
    const r = await loansService(campusId, { state: 'open', q: no })
    const loan = r.success ? r.data.loans.find((l) => l.accessionNo === no) : null
    if (!loan) { toast.error(r.success ? `Copy ${no} is not lent out` : r.message); return }
    setReturning(loan)
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
      <div className="space-y-3">
        <section className="space-y-2 rounded-2xl border border-border bg-card p-3">
          <p className="text-sm font-semibold">Take a book back</p>
          <form onSubmit={findBack} className="flex gap-1">
            <Input className="h-9" value={backNo} onChange={(e) => setBackNo(e.target.value)} placeholder="Accession no. of the copy" />
            <Button type="submit" size="sm" variant="outline"><RotateCcw className="mr-1 size-3.5" />Return</Button>
          </form>
        </section>
        <section className="space-y-2 rounded-2xl border border-border bg-card p-3">
          <p className="text-sm font-semibold">Lend a book: who borrows?</p>
          <form onSubmit={search} className="flex gap-1">
            <Input className="h-9" value={text} onChange={(e) => setText(e.target.value)} placeholder="Student name / GR No., or staff name" />
            <Button type="submit" size="icon-sm" variant="ghost"><Search className="size-4" /></Button>
          </form>
          {results && !results.length && <p className="text-xs text-muted-foreground">Nobody found at this campus.</p>}
          <div className="max-h-80 space-y-1 overflow-y-auto">
            {(results ?? []).map((p) => (
              <button key={`${p.type}-${p.id}`} type="button" onClick={() => setWho({ type: p.type, id: p.id })}
                className={cn('flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-sm hover:bg-muted', who?.type === p.type && who?.id === p.id ? 'border-primary bg-primary/5' : 'border-transparent')}>
                <PersonPhoto url={p.photo} name={p.name} className="size-8" />
                <span className="min-w-0"><span className="block truncate font-medium">{p.name}</span><span className="block truncate text-[11px] text-muted-foreground">{p.type === 'staff' ? 'Staff' : 'Student'} · {p.sub}</span></span>
              </button>
            ))}
          </div>
        </section>
      </div>
      <div>
        {who ? <BorrowerPanel key={`${who.type}-${who.id}`} campusId={campusId} who={who} stamp={stamp} onClose={() => setWho(null)} onReturn={setReturning} />
          : <div className="rounded-2xl border border-dashed border-border py-16 text-center text-sm text-muted-foreground">Find a student or staff member on the left to lend a book, or type a copy's accession number to take it back.</div>}
      </div>
      {returning && <ReturnDialog campusId={campusId} loan={returning} onClose={() => setReturning(null)}
        onDone={() => { setReturning(null); setBackNo(''); setStamp((n) => n + 1) }} />}
    </div>
  )
}

function BorrowerPanel({ campusId, who, stamp, onClose, onReturn }) {
  const q = useFeeQuery(`${campusId}|borrower|${who.type}|${who.id}|${stamp}`, () => borrowerService(campusId, who.type, who.id))
  const [accession, setAccession] = useState('')
  const [due, setDue] = useState('')
  const [busy, setBusy] = useState(false)
  const d = q.data
  const issue = async (e) => {
    e.preventDefault()
    if (!accession.trim()) return
    setBusy(true)
    const r = await issueBookService(campusId, { accessionNo: accession.trim(), borrowerType: who.type, borrowerId: who.id, dueOn: due || undefined })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(`Lent: ${r.data.loan.title} (copy ${r.data.loan.accessionNo}), due ${fmtDay(r.data.loan.dueOn)}`)
    setAccession('')
    q.reload()
  }
  const renew = async (l) => {
    const r = await renewLoanService(campusId, l.id)
    if (!r.success) { toast.error(r.message); return }
    toast.success(`Renewed: due ${fmtDay(r.data.loan.dueOn)}`)
    q.reload()
  }
  if (q.loading) return <Skeleton className="h-64 w-full rounded-2xl" />
  if (q.error) return <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>
  if (!d) return null
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-3">
        <PersonPhoto url={d.borrower.photo} name={d.borrower.name} className="size-14" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{d.borrower.name}</p>
          <p className="text-xs text-muted-foreground">{who.type === 'staff' ? 'Staff' : `Student${d.borrower.grNo ? ` · GR ${d.borrower.grNo}` : ''}${d.borrower.fatherName ? ` · ${d.borrower.fatherName}` : ''}`}</p>
          <p className="mt-1 text-xs">{d.open.length} of {d.limit} book(s) out{d.unpaidFines > 0 && <span className="ml-2 font-medium text-red-600 dark:text-red-400">Unpaid fine {rs(d.unpaidFines)}</span>}</p>
        </div>
        <Button type="button" size="icon-sm" variant="ghost" onClick={onClose}><X className="size-4" /></Button>
      </div>

      <form onSubmit={issue} className="flex flex-wrap items-end gap-2 rounded-2xl border border-border bg-card p-3">
        <div className="space-y-1"><Label htmlFor="dk-acc" className="text-xs">Accession no. of the copy</Label>
          <Input id="dk-acc" className="h-9 w-48" value={accession} onChange={(e) => setAccession(e.target.value)} disabled={!d.canBorrow} autoFocus /></div>
        <div className="space-y-1"><Label htmlFor="dk-due" className="text-xs">Due back</Label>
          <Input id="dk-due" type="date" className="h-9 w-40" value={due || d.dueIfIssuedToday} onChange={(e) => setDue(e.target.value)} disabled={!d.canBorrow} /></div>
        <Button type="submit" size="sm" disabled={busy || !d.canBorrow || !accession.trim()}><BookUp className="mr-1 size-3.5" />{busy ? 'Lending…' : 'Lend book'}</Button>
        {!d.canBorrow && <p className="w-full text-xs font-medium text-red-600 dark:text-red-400">{d.reason}</p>}
      </form>

      <section className="rounded-2xl border border-border bg-card">
        <p className="border-b border-border px-3 py-2 text-sm font-semibold">Books out now ({d.open.length})</p>
        {!d.open.length && <p className="px-3 py-4 text-sm text-muted-foreground">None.</p>}
        <div className="divide-y divide-border">
          {d.open.map((l) => (
            <div key={l.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{l.book?.title} <span className="font-mono text-xs text-muted-foreground">#{l.accessionNo}</span></p>
                <p className={cn('text-xs', l.overdue ? 'font-medium text-red-600 dark:text-red-400' : 'text-muted-foreground')}>
                  Lent {fmtDay(l.issuedOn)} · due {fmtDay(l.dueOn)}{l.overdue ? ` · ${l.lateDays} day(s) late · fine so far ${rs(l.fineSoFar)}` : ''}{l.renewals ? ` · renewed ${l.renewals}×` : ''}
                </p>
              </div>
              <Button type="button" size="xs" variant="outline" onClick={() => renew(l)} disabled={l.overdue}>Renew</Button>
              <Button type="button" size="xs" onClick={() => onReturn(l)}>Take back</Button>
            </div>
          ))}
        </div>
      </section>
      {d.history.length > 0 && (
        <section className="rounded-2xl border border-border bg-card">
          <p className="border-b border-border px-3 py-2 text-sm font-semibold">Earlier ({d.history.length})</p>
          <div className="divide-y divide-border text-xs">
            {d.history.map((l) => (
              <p key={l.id} className="px-3 py-1.5">{l.book?.title} · {fmtDay(l.issuedOn)} → {fmtDay(l.returnedOn)}{l.fine.amount > 0 ? ` · fine ${rs(l.fine.amount)} (${l.fine.status})` : ''}</p>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
