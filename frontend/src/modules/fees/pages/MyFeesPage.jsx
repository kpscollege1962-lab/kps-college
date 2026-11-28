import { useEffect } from 'react'
import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useMyFeeChallans } from '../hooks/useMyFeeChallans'
import { CHALLAN_STATUS, longDate, methodLabel, rupees } from '../utils/feeFormat'

// Student → My fees: what is owed now, each challan of the session with its lines and the
// payments made (receipt numbers). Payments are made at the school / bank.
export default function MyFeesPage() {
  const { challans, loading, error, fetchMyChallans } = useMyFeeChallans()

  useEffect(() => {
    fetchMyChallans()
  }, [fetchMyChallans])

  const live = challans.filter((c) => c.status !== 'cancelled')
  const owed = live.reduce((s, c) => s + (c.balance ?? 0), 0)
  const open = live.find((c) => c.balance > 0)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My Fees</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Your fee challans for this session. Pay at the school accounts office or at the bank shown on the challan.
        </p>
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

      <div className="space-y-3">
        {challans.map((c) => {
          const meta = CHALLAN_STATUS[c.isOverdue ? 'overdue' : c.status]
          const payments = c.payments.filter((p) => !p.voided)
          return (
            <div key={c.id} className="space-y-2 rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{c.period} <span className="font-mono text-xs text-muted-foreground">{c.challanNo}</span></span>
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
              <p className="text-xs text-muted-foreground">Due {longDate(c.dueDate)}</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}
