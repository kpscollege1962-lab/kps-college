import { useOutletContext, useSearchParams } from 'react-router'
import { Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import ROLES from '@/constants/roles'
import { toLocalDateString } from '@/lib/dateUtils'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { profitLossService } from '../services/finance.service'
import { rupees, longDate, monthBounds, isDay } from '../utils/financeFormat'
import { Field } from '../components/Bits'

// Finance → Profit & loss for a period (cash basis): fees + other income, minus the campus's own
// expenses and salaries = profit before shared costs; minus shared school costs = profit.
// Super Admin / School Admin can see all campuses together (with a column per campus).
export default function ProfitLossPage() {
  const { campusId } = useOutletContext()
  const { activeRole } = useRoleContext()
  const global = [ROLES.SUPER_ADMIN, ROLES.SCHOOL_ADMIN].includes(activeRole?.roleName)
  const [params, setParams] = useSearchParams()
  const month = monthBounds(0)
  const from = isDay(params.get('from')) ? params.get('from') : month.from
  const to = isDay(params.get('to')) ? params.get('to') : month.to
  const scope = global && params.get('scope') === 'all' ? 'all' : campusId
  const set = (changes) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) { if (v == null) next.delete(k); else next.set(k, v) }
    setParams(next, { replace: true })
  }
  const today = toLocalDateString()
  const presets = [
    ['This month', monthBounds(0)], ['Last month', monthBounds(-1)],
    ['This year', { from: `${today.slice(0, 4)}-01-01`, to: today }],
  ]
  const { data, error, loading } = useFeeQuery(`${scope}|pl|${from}|${to}`, () => profitLossService(scope, { from, to }))
  const { print, portal } = usePrintJob()

  const statement = (pl, forPrint) => (
    <table className={cn('w-full', forPrint ? 'text-[11px] text-black' : 'text-sm')}>
      <tbody>
        <Head>Income</Head>
        <Row k="Fees received" v={pl.income.fees} />
        {pl.income.other.map((o) => <Row key={o.name} k={o.name} v={o.amount} />)}
        <Row k="Total income" v={pl.income.total} bold />
        <Head>Costs</Head>
        <Row k={`Salaries${pl.costs.salaryRuns.length ? ` (${pl.costs.salaryRuns.join(', ')})` : ''}`} v={pl.costs.salaries} />
        {pl.costs.expenses.map((e) => <Row key={e.name} k={e.name} v={e.amount} />)}
        <Row k="Total costs" v={pl.costs.total} bold />
        <Row k="Profit before shared costs" v={pl.profitBeforeShared} bold tone />
        {pl.sharedCosts.total > 0 && (
          <>
            <Head>Shared school costs</Head>
            {pl.sharedCosts.expenses.map((e) => <Row key={e.name} k={e.name} v={e.amount} />)}
            <Row k="Total shared costs" v={pl.sharedCosts.total} bold />
          </>
        )}
        <tr className="border-t-2 border-foreground"><td className="py-2 text-base font-bold">{pl.profit >= 0 ? 'Profit' : 'Loss'}</td><td className={cn('py-2 text-right text-base font-bold tabular-nums', !forPrint && (pl.profit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'))}>{rupees(pl.profit)}</td></tr>
        {pl.advancesGiven > 0 && <tr><td colSpan={2} className="pt-1 text-[11px] text-muted-foreground">Staff advances given ({rupees(pl.advancesGiven)}) are not costs: they come back from salaries.</td></tr>}
      </tbody>
    </table>
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        {global && (
          <Field label="Show">
            <Select value={scope === 'all' ? 'all' : 'campus'} onValueChange={(v) => set({ scope: v === 'all' ? 'all' : null })}>
              <SelectTrigger className="h-8 w-44"><SelectValue>{(v) => (v === 'all' ? 'All campuses' : 'This campus')}</SelectValue></SelectTrigger>
              <SelectContent><SelectItem value="campus">This campus</SelectItem><SelectItem value="all">All campuses</SelectItem></SelectContent>
            </Select>
          </Field>
        )}
        <Field label="From"><Input type="date" value={from} onChange={(e) => e.target.value && set({ from: e.target.value, ...(to < e.target.value ? { to: e.target.value } : {}) })} className="h-8 w-40" /></Field>
        <Field label="To"><Input type="date" value={to} min={from} onChange={(e) => e.target.value && set({ to: e.target.value })} className="h-8 w-40" /></Field>
        {presets.map(([label, r]) => <Button key={label} type="button" size="sm" variant="ghost" onClick={() => set(r)}>{label}</Button>)}
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!data}
          onClick={() => print(
            <div className="fee-page space-y-3 text-black">
              <h2 className="text-base font-bold">Profit &amp; loss · {scope === 'all' ? 'All campuses' : 'Campus'} · {longDate(from)} to {longDate(to)}</h2>
              {statement(data, true)}
              {data.campuses?.map((c) => <div key={c.campusId} className="pt-3"><h3 className="text-sm font-bold">{c.name}</h3>{statement(c, true)}</div>)}
            </div>,
          )}>
          <Printer className="mr-1.5 size-3.5" />Print
        </Button>
      </div>
      {loading && <Skeleton className="h-64 w-full rounded-2xl" />}
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {data && (
        <div className={cn('grid gap-4', data.campuses && 'lg:grid-cols-3')}>
          <div className="rounded-2xl border border-border bg-card p-4">
            <p className="mb-2 font-semibold">{scope === 'all' ? 'All campuses' : 'This campus'} · {longDate(from)} – {longDate(to)}</p>
            {statement(data, false)}
          </div>
          {data.campuses?.map((c) => (
            <div key={c.campusId} className="rounded-2xl border border-border bg-card p-4">
              <p className="mb-2 font-semibold">{c.name}</p>
              {statement(c, false)}
            </div>
          ))}
        </div>
      )}
      {portal}
    </div>
  )
}

const Head = ({ children }) => <tr><td colSpan={2} className="pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{children}</td></tr>
const Row = ({ k, v, bold, tone }) => (
  <tr className={cn(bold && 'border-t border-border font-semibold')}>
    <td className="py-0.5 pr-3">{k}</td>
    <td className={cn('py-0.5 text-right tabular-nums', tone && (v >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'))}>{rupees(v)}</td>
  </tr>
)
