import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { collectFineService, finesService, waiveFineService } from '../api/library.api'
import { fmtDay, rs } from '../utils/libraryFormat'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'

const STATUSES = [['unpaid', 'Unpaid'], ['paid', 'Paid'], ['waived', 'Waived'], ['all', 'All']]

// Fines (late return, lost / damaged copy): collect = into the campus cash book ("Library fine"
// other income, receipt reference LIB-<loan>); waive = Campus Admin / admins, with a reason.
export default function FinesPage() {
  const { campusId, canWrite, canWaive } = useOutletContext()
  const [status, setStatus] = useState('unpaid')
  const [stamp, setStamp] = useState(0)
  const [waiving, setWaiving] = useState(null)
  const list = useFeeQuery(`${campusId}|lib-fines|${status}|${stamp}`, () => finesService(campusId, { status }))
  const fines = list.data?.fines ?? []
  const sort = useTableSort(fines, {
    who: (l) => l.borrower.name, book: (l) => l.book?.title, back: (l) => l.returnedOn, why: (l) => l.fine.reason,
    amount: (l) => l.fine.amount, status: (l) => l.fine.status,
  })
  const collect = async (l) => {
    if (!window.confirm(`Collect ${rs(l.fine.amount)} from ${l.borrower.name}? It goes into the cash book.`)) return
    const r = await collectFineService(campusId, l.id, {})
    if (!r.success) { toast.error(r.message); return }
    toast.success(`Collected ${rs(l.fine.amount)}: in the cash book (LIB-${l.id})`)
    setStamp((n) => n + 1)
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1">{STATUSES.map(([v, l]) => <Button key={v} type="button" size="xs" variant={status === v ? 'default' : 'outline'} onClick={() => setStatus(v)}>{l}</Button>)}</div>
        {list.data && <span className="text-sm text-muted-foreground">{fines.length} fine(s) · total {rs(list.data.total)}</span>}
      </div>
      {list.loading && <Skeleton className="h-40 w-full rounded-2xl" />}
      {list.error && <Alert variant="destructive"><AlertDescription>{list.error}</AlertDescription></Alert>}
      {list.data && !fines.length && <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">No fines here.</div>}
      {fines.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border text-left text-xs text-muted-foreground">
              {[['who', 'Borrower'], ['book', 'Book'], ['back', 'Returned'], ['why', 'Why'], ['amount', 'Amount'], ['status', 'Status'], ['', '']].map(([k, h], i) => <SortHead key={i} sort={sort} k={k} className="px-3 py-2 font-medium">{h}</SortHead>)}
            </tr></thead>
            <tbody className="divide-y divide-border">
              {sort.rows.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2">{l.borrower.name}<span className="block text-[11px] text-muted-foreground">{l.borrower.type === 'staff' ? 'Staff' : `GR ${l.borrower.grNo ?? ''}`}</span></td>
                  <td className="px-3 py-2" dir="auto">{l.book?.title} <span className="font-mono text-xs text-muted-foreground">#{l.accessionNo}</span></td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs">{fmtDay(l.returnedOn)}</td>
                  <td className="px-3 py-2 text-xs">{l.fine.reason}{l.fine.waiveReason ? ` · waived: ${l.fine.waiveReason}` : ''}</td>
                  <td className="whitespace-nowrap px-3 py-2 font-medium">{rs(l.fine.amount)}</td>
                  <td className="px-3 py-2 text-xs">{l.fine.status === 'paid' ? `Paid ${fmtDay(l.fine.paidOn)}` : l.fine.status === 'waived' ? 'Waived' : 'Unpaid'}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {l.fine.status === 'unpaid' && canWrite && <Button type="button" size="xs" className="mr-1" onClick={() => collect(l)}>Collect</Button>}
                    {l.fine.status === 'unpaid' && canWaive && <Button type="button" size="xs" variant="ghost" onClick={() => setWaiving(l)}>Waive</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {waiving && <WaiveDialog campusId={campusId} loan={waiving} onClose={() => setWaiving(null)} onDone={() => { setWaiving(null); setStamp((n) => n + 1) }} />}
    </div>
  )
}

function WaiveDialog({ campusId, loan, onClose, onDone }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    const r = await waiveFineService(campusId, loan.id, reason.trim())
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Fine waived')
    onDone()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Waive the fine?</DialogTitle>
          <DialogDescription>{rs(loan.fine.amount)} · {loan.borrower.name} · {loan.book?.title}. It stays on record as waived.</DialogDescription>
        </DialogHeader>
        <Input value={reason} maxLength={255} onChange={(e) => setReason(e.target.value)} placeholder="Why (e.g. ill, the book was already damaged)" autoFocus />
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={busy || !reason.trim()} onClick={save}>Waive</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
