import { useNavigate } from 'react-router'
import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { methodLabel } from '@/modules/fees/utils/feeFormat'
import { financeDashboardService } from '../services/finance.service'
import { rupees, longDate } from '../utils/financeFormat'
import { Stat } from './Bits'

// Home → finance at a glance (for whoever can read finance reports): today's fee collection, the
// month's income / costs / profit, fees owed, cash and bank, the last 6 months and recent receipts.
// `scope` = a campus id, or 'all' for the whole school (Super Admin / School Admin).
export default function FinanceDashboard({ scope }) {
  const navigate = useNavigate()
  const { data: d, error, loading } = useFeeQuery(`dash|${scope}`, () => financeDashboardService(scope))
  if (loading) return <Skeleton className="h-64 w-full rounded-2xl" />
  if (error) return <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
  if (!d) return null
  const max = Math.max(1, ...d.trend.map((t) => Math.max(t.income, t.costs)))
  const go = (path) => () => navigate(path)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        <button type="button" onClick={go('/portal/fees/collection')} className="text-left"><Stat label="Fees collected today" value={rupees(d.collectedToday)} tone="green" /></button>
        <Stat label={`Income · ${d.period}`} value={rupees(d.month.income)} sub={`fees ${rupees(d.month.fees)}`} />
        <Stat label={`Costs · ${d.period}`} value={rupees(d.month.expenses + d.month.salaries)} sub={`salaries ${rupees(d.month.salaries)}`} />
        <button type="button" onClick={go('/portal/finance/reports')} className="text-left"><Stat label={`${d.month.profit >= 0 ? 'Profit' : 'Loss'} · ${d.period}`} value={rupees(d.month.profit)} tone={d.month.profit >= 0 ? 'green' : 'red'} /></button>
        <button type="button" onClick={go('/portal/fees/defaulters')} className="text-left"><Stat label="Fees owed" value={rupees(d.fees.outstanding)} sub={`${d.fees.overdueStudents} student(s) overdue`} tone={d.fees.overdueAmount ? 'red' : null} /></button>
        <button type="button" onClick={go('/portal/finance/accounts')} className="text-left"><Stat label="Cash · bank" value={rupees(d.cash + d.bank)} sub={`cash ${rupees(d.cash)} · bank ${rupees(d.bank)}`} /></button>
      </div>
      {(d.pendingExpenses > 0 || d.advancesOwed > 0) && (
        <p className="text-sm">
          {d.pendingExpenses > 0 && <button type="button" onClick={go('/portal/finance/expenses?status=pending')} className="mr-4 text-amber-600 underline-offset-2 hover:underline">{d.pendingExpenses} expense(s) waiting approval</button>}
          {d.advancesOwed > 0 && <span className="text-muted-foreground">Staff advances still to recover: {rupees(d.advancesOwed)}</span>}
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="mb-3 text-sm font-semibold">Last 6 months: income and costs</p>
          <div className="space-y-2">
            {d.trend.map((t) => (
              <div key={t.period} className="grid grid-cols-[4.5rem_1fr_6.5rem] items-center gap-2 text-xs">
                <span className="text-muted-foreground">{t.period}</span>
                <div className="space-y-0.5">
                  <div className="h-2 rounded bg-emerald-500" style={{ width: `${(t.income / max) * 100}%` }} title={`Income ${rupees(t.income)}`} />
                  <div className="h-2 rounded bg-red-400" style={{ width: `${(t.costs / max) * 100}%` }} title={`Costs ${rupees(t.costs)}`} />
                </div>
                <span className={cn('text-right font-semibold tabular-nums', t.profit < 0 && 'text-red-600 dark:text-red-400')}>{rupees(t.profit)}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 flex gap-3 text-[11px] text-muted-foreground">
            <span><span className="mr-1 inline-block size-2 rounded bg-emerald-500" />Income</span>
            <span><span className="mr-1 inline-block size-2 rounded bg-red-400" />Costs</span>
            <span>Right: profit / loss</span>
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="mb-2 text-sm font-semibold">Latest fee receipts</p>
          {d.recentReceipts.length === 0 ? <p className="text-sm text-muted-foreground">None yet.</p> : (
            <div className="divide-y divide-border">
              {d.recentReceipts.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.studentName}</p>
                    <p className="text-[11px] text-muted-foreground">{r.receiptNo} · {r.period} · {methodLabel(r.method)} · {longDate(r.date)}</p>
                  </div>
                  <span className="font-semibold tabular-nums">{rupees(r.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
