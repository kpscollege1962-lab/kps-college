import { useEffect } from 'react'
import { useSearchParams } from 'react-router'
import { Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'
import { usePrintJob } from '../components/FeePrint'
import { useFeePrintouts } from '../hooks/useFeePrintouts'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useMyFeeChallans } from '../hooks/useMyFeeChallans'
import { CHALLAN_STATUS, longDate, methodLabel, periodOf, rupees } from '../utils/feeFormat'

// Student → My fees: what is owed now, each challan of the session (and of the session before the
// promotion, tagged with it: what is unpaid there is paid now too) with its lines and the
// payments made (receipt numbers); an unpaid challan can be printed (3 copies, to pay at the bank).
// Views (URL `view`, one per sidebar entry): all | pending (to pay, by due date) | paid (payments made).
const VIEWS = [
  { value: 'all', label: 'All challans' },
  { value: 'pending', label: 'Pending payments' },
  { value: 'paid', label: 'Payments made' },
]

export default function MyFeesPage() {
  const { challans, settings, campusId, loading, error, fetchMyChallans } = useMyFeeChallans()
  const [params, setParams] = useSearchParams()
  const view = VIEWS.some((v) => v.value === params.get('view')) ? params.get('view') : 'all'
  const setView = (v) => { const n = new URLSearchParams(params); if (v === 'all') n.delete('view'); else n.set('view', v); setParams(n, { replace: true }) }
  const printer = usePrintJob()
  const printouts = useFeePrintouts(campusId, { mine: true })
  const branding = useSheetBranding(campusId, Boolean(campusId))

  useEffect(() => {
    fetchMyChallans()
  }, [fetchMyChallans])

  const live = challans.filter((c) => c.status !== 'cancelled')
  const owed = live.reduce((s, c) => s + (c.balance ?? 0), 0)
  const open = live.filter((c) => c.balance > 0).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))[0] // the oldest first
  // every payment, newest first (Payments made)
  const paidList = live.flatMap((c) => c.payments.filter((p) => !p.voided).map((p) => ({ ...p, period: periodOf(c), challanNo: c.challanNo })))
    .sort((a, b) => String(b.paymentDate).localeCompare(String(a.paymentDate)) || b.id - a.id)
  const shown = view === 'pending'
    ? live.filter((c) => c.balance > 0 && c.status !== 'carried').sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
    : challans
  const printChallan = async (c) => {
    const node = await printouts.challansReady([c], settings, branding.titleUrl)
    if (node) printer.print(node, 'landscape')
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My Fees</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Your fee challans. Pay at the school accounts office or at the bank shown on the challan (print it here).
        </p>
      </div>
      <div className="flex flex-wrap gap-1">
        {VIEWS.map((v) => <Button key={v.value} type="button" size="sm" variant={view === v.value ? 'default' : 'outline'} onClick={() => setView(v.value)}>{v.label}</Button>)}
      </div>

      {loading && <Skeleton className="h-40 w-full rounded-2xl" />}
      {!loading && error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

      {!loading && !error && (
        <div className={cn('rounded-2xl border p-4', owed > 0 ? 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/30' : 'border-emerald-300 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30')}>
          <p className="text-sm text-muted-foreground">{owed > 0 ? 'To pay now' : 'Nothing to pay'}</p>
          <p className="text-3xl font-bold">{rupees(owed)}</p>
          {open && (
            <p className="mt-1 text-sm">
              Challan {open.challanNo} · due {longDate(open.dueDate)}
              {open.isOverdue && <span className="font-medium text-red-600 dark:text-red-400"> · overdue{open.pendingFine ? `, a late fine of ${rupees(open.pendingFine)} is added` : ''}</span>}
            </p>
          )}
        </div>
      )}

      {!loading && !error && challans.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border py-16 text-center text-sm text-muted-foreground">No fee challans yet.</div>
      )}

      {view === 'paid' && !loading && !error && (
        paidList.length ? (
          <div className="overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-border text-left text-xs text-muted-foreground">
                {['Date', 'Amount', 'For', 'How', 'Receipt'].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-border">
                {paidList.map((p, i) => (
                  <tr key={p.id} className={cn(i === 0 && 'bg-emerald-50/60 dark:bg-emerald-950/20')}>
                    <td className="whitespace-nowrap px-3 py-2">{longDate(p.paymentDate)}{i === 0 && <span className="ml-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">last payment</span>}</td>
                    <td className="px-3 py-2 font-medium tabular-nums">{rupees(p.amount)}</td>
                    <td className="px-3 py-2">{p.period} <span className="font-mono text-xs text-muted-foreground">{p.challanNo}</span></td>
                    <td className="px-3 py-2">{methodLabel(p.method)}</td>
                    <td className="px-3 py-2 font-mono text-xs">{p.receiptNo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">No payments yet.</div>
      )}
      {view === 'pending' && !loading && !error && challans.length > 0 && !shown.length && (
        <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">Nothing pending: every challan is paid.</div>
      )}

      {view !== 'paid' && <div className="space-y-3">
        {shown.map((c) => {
          const meta = CHALLAN_STATUS[c.isOverdue ? 'overdue' : c.status]
          const payments = c.payments.filter((p) => !p.voided)
          return (
            <div key={c.id} className="space-y-2 rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{periodOf(c)} <span className="font-mono text-xs text-muted-foreground">{c.challanNo}</span>{c.fromSession && <span className="ml-1.5 text-xs font-normal text-muted-foreground">session {c.fromSession}</span>}</span>
                <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', meta?.className)}>{meta?.label ?? c.status}</span>
              </div>
              <div className="text-sm">
                {c.items.map((i) => (
                  <div key={i.id} className="flex justify-between py-0.5">
                    <span className="text-muted-foreground">{i.label}</span><span className="tabular-nums">{rupees(i.amount)}</span>
                  </div>
                ))}
                <div className="mt-1 flex justify-between border-t border-border pt-1 font-medium"><span>Total</span><span>{rupees(c.total)}</span></div>
                {c.balance > 0 && <div className="flex justify-between font-semibold text-red-600 dark:text-red-400"><span>Still to pay</span><span>{rupees(c.balance)}</span></div>}
                {c.carriedToChallanNo && <p className="text-xs text-muted-foreground">Unpaid balance moved to challan {c.carriedToChallanNo}.</p>}
              </div>
              {payments.length > 0 && (
                <div className="space-y-0.5 border-t border-border pt-2 text-xs text-muted-foreground">
                  {payments.map((p) => (
                    <p key={p.id}>Paid {rupees(p.amount)} on {longDate(p.paymentDate)} ({methodLabel(p.method)}) · receipt {p.receiptNo}</p>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className={cn('text-xs', c.isOverdue ? 'font-medium text-red-600 dark:text-red-400' : 'text-muted-foreground')}>Due {longDate(c.dueDate)}{c.isOverdue ? ' · overdue' : ''}</p>
                {c.balance > 0 && c.status !== 'carried' && settings && (
                  <Button type="button" size="xs" variant="outline" disabled={printer.printing} onClick={() => printChallan(c)}><Printer className="mr-1 size-3.5" />Print challan</Button>
                )}
              </div>
            </div>
          )
        })}
      </div>}
      {printer.portal}
    </div>
  )
}
