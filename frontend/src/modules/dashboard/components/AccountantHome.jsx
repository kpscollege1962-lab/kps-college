import { useNavigate } from 'react-router'
import { BadgeCheck, FilePlus2, ListChecks, Receipt, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ChartCard, ChartEmpty } from '@/components/charts/Charts'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { listClearancesService } from '@/modules/fees/services/feeOffice.service'
import { Stat } from '@/modules/finance/components/Bits'
import { financeDashboardService } from '@/modules/finance/services/finance.service'
import { FinanceTrendCard, LatestReceipts } from '@/modules/finance/components/FinanceDashboard'
import { rupees } from '@/modules/finance/utils/financeFormat'
import { DashError, DashLoading, GraphRow } from './DashParts'

// Home of the Accountant (students' fee accounts and the cash book): quick buttons, the fee
// figures, income and costs, students who left and still need fee clearance, the latest receipts.
// No staff pay (salaries / advances) and nothing of the examination.
export default function AccountantHome({ campusId }) {
  const navigate = useNavigate()
  const money = useFeeQuery(campusId ? `acc-home|${campusId}` : null, () => financeDashboardService(campusId))
  const waiting = useFeeQuery(campusId ? `acc-home-clear|${campusId}` : null, () => listClearancesService(campusId, { view: 'waiting' }))
  if (money.loading) return <DashLoading tiles={6} />
  if (money.error) return <DashError>{money.error}</DashError>
  const d = money.data
  if (!d) return null
  const left = waiting.data ?? []
  const go = (path) => () => navigate(path)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={go('/portal/fees/collect')}><Wallet className="mr-1 size-3.5" />Collect fee</Button>
        <Button type="button" size="sm" variant="outline" onClick={go('/portal/fees/challans')}><FilePlus2 className="mr-1 size-3.5" />Challans</Button>
        <Button type="button" size="sm" variant="outline" onClick={go('/portal/fees/defaulters')}><ListChecks className="mr-1 size-3.5" />Defaulters</Button>
        <Button type="button" size="sm" variant="outline" onClick={go('/portal/fees/clearance')}><BadgeCheck className="mr-1 size-3.5" />Fee clearance</Button>
        <Button type="button" size="sm" variant="outline" onClick={go('/portal/finance/expenses')}><Receipt className="mr-1 size-3.5" />Expenses</Button>
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Fees collected today" value={rupees(d.collectedToday)} tone="green" onClick={go('/portal/fees/collection')} />
        <Stat label={`Fees · ${d.period}`} value={rupees(d.month.fees)} sub="collected this month" onClick={go('/portal/fees/collection')} />
        <Stat label="Fees owed" value={rupees(d.fees.outstanding)} sub={`${d.fees.overdueStudents} student(s) overdue`} tone={d.fees.overdueAmount ? 'red' : null} onClick={go('/portal/fees/defaulters')} />
        <Stat label="Overdue" value={rupees(d.fees.overdueAmount)} sub="past the due date" tone={d.fees.overdueAmount ? 'red' : null} onClick={go('/portal/fees/defaulters')} />
        <Stat label="Cash · bank" value={rupees(d.cash + d.bank)} sub={`cash ${rupees(d.cash)} · bank ${rupees(d.bank)}`} onClick={go('/portal/finance/accounts')} />
        <Stat label="Fee clearance" value={left.length} sub="left, account still open" tone={left.length ? 'red' : null} onClick={go('/portal/fees/clearance')} />
      </div>
      {d.pendingExpenses > 0 && (
        <button type="button" onClick={go('/portal/finance/expenses?status=pending')} className="text-sm text-amber-600 underline-offset-2 hover:underline dark:text-amber-400">
          {d.pendingExpenses} expense(s) waiting approval
        </button>
      )}

      <GraphRow>
        <FinanceTrendCard d={d} />
        <ChartCard title="Fee clearance" subtitle="Students who left: close their fee account (needed for the SLC)" className="lg:col-span-2"
          action={<Button type="button" size="xs" variant="outline" onClick={go('/portal/fees/clearance')}>Open</Button>}>
          {!left.length ? <ChartEmpty>No student who left is waiting for fee clearance.</ChartEmpty> : (
            <div className="divide-y divide-border text-sm">
              {left.slice(0, 8).map((s) => (
                <button key={s.enrollmentId} type="button" onClick={go(`/portal/fees/clearance?student=${s.id}`)}
                  className="flex w-full items-center justify-between gap-3 py-1.5 text-left hover:bg-muted/40">
                  <span className="min-w-0 truncate"><b>{s.fullName}</b> <span className="text-xs text-muted-foreground">GR {s.grNo}</span></span>
                  <span className={s.owed > 0 ? 'text-xs font-medium text-red-600 dark:text-red-400' : 'text-xs text-emerald-600'}>
                    {s.owed > 0 ? `${rupees(s.owed)} owed` : 'ready to close'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </ChartCard>
      </GraphRow>

      <LatestReceipts d={d} />
    </div>
  )
}
