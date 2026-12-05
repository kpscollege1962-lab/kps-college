import { useNavigate } from 'react-router'
import { ChartCard, ChartEmpty, ColumnChart } from '@/components/charts/Charts'
import { methodLabel } from '@/modules/fees/utils/feeFormat'
import { rupees, longDate, MONTH_NAMES } from '../utils/financeFormat'
import { Stat } from './Bits'

// Home → the school's money at a glance (for whoever can read finance reports). The pieces are
// placed by the Home dashboard: the figure tiles, the income / costs chart (one card of the graph
// row) and the notes + latest receipts under the graphs. `d` = GET .../finance/reports/dashboard.

export function FinanceTiles({ d }) {
  const navigate = useNavigate()
  const go = (path) => () => navigate(path)
  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
      <Stat label="Fees collected today" value={rupees(d.collectedToday)} tone="green" onClick={go('/portal/fees/collection')} />
      <Stat label={`Income · ${d.period}`} value={rupees(d.month.income)} sub={`fees ${rupees(d.month.fees)}`} />
      <Stat label={`Costs · ${d.period}`} value={rupees(d.month.expenses + d.month.salaries)} sub={`salaries ${rupees(d.month.salaries)}`} />
      <Stat label={`${d.month.profit >= 0 ? 'Profit' : 'Loss'} · ${d.period}`} value={rupees(d.month.profit)} tone={d.month.profit >= 0 ? 'green' : 'red'} onClick={go('/portal/finance/reports')} />
      <Stat label="Fees owed" value={rupees(d.fees.outstanding)} sub={`${d.fees.overdueStudents} student(s) overdue`} tone={d.fees.overdueAmount ? 'red' : null} onClick={go('/portal/fees/defaulters')} />
      <Stat label="Cash · bank" value={rupees(d.cash + d.bank)} sub={`cash ${rupees(d.cash)} · bank ${rupees(d.bank)}`} onClick={go('/portal/finance/accounts')} />
    </div>
  )
}

// Income and costs side by side per month (one axis: both are rupees); profit in the tooltip.
export function FinanceTrendCard({ d }) {
  const data = d.trend.map((t) => ({
    label: MONTH_NAMES[t.month - 1]?.slice(0, 3) ?? t.period,
    title: t.period,
    values: { income: t.income, costs: t.costs },
    profit: t.profit,
  }))
  const empty = data.every((x) => !x.values.income && !x.values.costs)
  return (
    <ChartCard title="Income and costs" subtitle="Last 6 months, in rupees">
      {empty ? <ChartEmpty>No money in or out yet.</ChartEmpty> : (
        <ColumnChart
          data={data}
          series={[{ key: 'income', name: 'Income', color: 'var(--viz-1)' }, { key: 'costs', name: 'Costs', color: 'var(--viz-2)' }]}
          format={(v) => rupees(v)}
          tooltipExtra={(x) => (
            <p className="mt-0.5 border-t border-border pt-0.5 text-[11px]">
              {x.profit >= 0 ? 'Profit' : 'Loss'} <span className="font-semibold tabular-nums">{rupees(x.profit)}</span>
            </p>
          )}
        />
      )}
    </ChartCard>
  )
}

export function FinanceNotes({ d }) {
  const navigate = useNavigate()
  if (!(d.pendingExpenses > 0 || d.advancesOwed > 0)) return null
  return (
    <p className="text-sm">
      {d.pendingExpenses > 0 && (
        <button type="button" onClick={() => navigate('/portal/finance/expenses?status=pending')} className="mr-4 text-amber-600 underline-offset-2 hover:underline dark:text-amber-400">
          {d.pendingExpenses} expense(s) waiting approval
        </button>
      )}
      {d.advancesOwed > 0 && <span className="text-muted-foreground">Staff advances still to recover: {rupees(d.advancesOwed)}</span>}
    </p>
  )
}

export function LatestReceipts({ d }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="mb-2 text-sm font-semibold">Latest fee receipts</p>
      {d.recentReceipts.length === 0 ? <p className="text-sm text-muted-foreground">None yet.</p> : (
        <div className="grid gap-x-6 divide-y divide-border md:grid-cols-2 md:divide-y-0">
          {d.recentReceipts.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-3 border-border py-1.5 text-sm md:border-b">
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
  )
}
