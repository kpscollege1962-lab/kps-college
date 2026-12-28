import { useOutletContext, useSearchParams } from 'react-router'
import { Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toLocalDateString } from '@/lib/dateUtils'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { profitLossService } from '../services/finance.service'
import { rupees, longDate, monthBounds, isDay } from '../utils/financeFormat'
import { Field } from '../components/Bits'
import ReportTitle from '@/components/print/ReportTitle'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'

// Finance → Profit & loss for a period (cash basis): fees + other income, minus the campus's own
// expenses and salaries = profit before shared costs; minus shared school costs = profit.
// Super Admin / School Admin can see all campuses together (with a column per campus).
// Every figure is read from the cash book (the accounts of Cash & bank); under the statement:
// each account's opening / in / out / closing for the period and the cash book check.
export default function ProfitLossPage() {
  const { campusId, brandCampusId } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const month = monthBounds(0)
  const from = isDay(params.get('from')) ? params.get('from') : month.from
  const to = isDay(params.get('to')) ? params.get('to') : month.to
  const scope = campusId // a campus, or 'all' (picked at the top of Accounts & finance)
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
  const branding = useSheetBranding(brandCampusId)

  const statement = (pl, forPrint) => (
    <table className={cn('w-full', forPrint ? 'text-[11px] text-black' : 'text-sm')}>
      <tbody>
        <Head>Income</Head>
        <Row k="Fees received" v={pl.income.fees} />
        {pl.income.other.map((o) => <Row key={o.name} k={o.name} v={o.amount} />)}
        <Row k="Total income" v={pl.income.total} bold />
        <Head>Costs</Head>
        <Row k={`Salaries paid${pl.costs.salaryRuns.length ? ` (${pl.costs.salaryRuns.join(', ')})` : ''}`} v={pl.costs.salariesPaid ?? pl.costs.salaries} />
        {pl.costs.advanceRecovered > 0 && <Row k="Advances recovered from salaries (not cash)" v={pl.costs.advanceRecovered} />}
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
        <Field label="From"><Input type="date" value={from} onChange={(e) => e.target.value && set({ from: e.target.value, ...(to < e.target.value ? { to: e.target.value } : {}) })} className="h-8 w-40" /></Field>
        <Field label="To"><Input type="date" value={to} min={from} onChange={(e) => e.target.value && set({ to: e.target.value })} className="h-8 w-40" /></Field>
        {presets.map(([label, r]) => <Button key={label} type="button" size="sm" variant="ghost" onClick={() => set(r)}>{label}</Button>)}
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!data}
          onClick={() => print(
            <div className="fee-page report-print space-y-3 text-black">
              <ReportTitle titleUrl={branding.titleUrl} branding={branding} />
              <h2 className="text-base font-bold">Profit &amp; loss · {scope === 'all' ? 'All campuses' : 'Campus'} · {longDate(from)} to {longDate(to)}</h2>
              {statement(data, true)}
              <CashCheck check={data.check} forPrint />
              {data.campuses?.map((c) => <div key={c.campusId} className="pt-3"><h3 className="text-sm font-bold">{c.name}</h3>{statement(c, true)}</div>)}
              {data.accounts && <AccountsTable accounts={data.accounts} from={from} to={to} forPrint />}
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
            <CashCheck check={data.check} />
          </div>
          {data.campuses?.map((c) => (
            <div key={c.campusId} className="rounded-2xl border border-border bg-card p-4">
              <p className="mb-2 font-semibold">{c.name}</p>
              {statement(c, false)}
            </div>
          ))}
        </div>
      )}
      {data?.accounts && <AccountsTable accounts={data.accounts} from={from} to={to} />}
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

// The cash book of the period by kind: money in = income, money out = costs paid + advances given
// (transfers between accounts are neither). Shows that nothing is left out of the statement.
function CashCheck({ check, forPrint = false }) {
  if (!check) return null
  const good = check.inMatches && check.outMatches
  return (
    <div className={cn('mt-3 rounded-lg border px-3 py-2 text-xs', forPrint ? 'border-black' : good ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200' : 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200')}>
      <p className="font-semibold">{good ? 'Matches the cash book' : 'Does NOT match the cash book: tell the Super Admin'}</p>
      <p>
        Money in {rupees(check.moneyIn)} · money out {rupees(check.moneyOut)}
        {(check.transfersIn > 0 || check.transfersOut > 0) && <> · transfers between accounts {rupees(check.transfersOut)} (not income or cost)</>}
      </p>
    </div>
  )
}

// Each account: opening balance, money in, money out, closing balance for the period.
function AccountsTable({ accounts, from, to, forPrint = false }) {
  if (!accounts?.length) return null
  const total = (k) => accounts.reduce((t, a) => t + a[k], 0)
  return (
    <div className={cn(forPrint ? 'pt-3 text-[11px] text-black' : 'rounded-2xl border border-border bg-card p-4 text-sm')}>
      <p className="mb-2 font-semibold">Cash &amp; bank accounts · {longDate(from)} – {longDate(to)}</p>
      <table className="w-full">
        <thead>
          <tr className={cn('border-b text-left text-xs', forPrint ? 'border-black' : 'border-border text-muted-foreground')}>
            <th className="py-1 font-medium">Account</th>
            <th className="py-1 text-right font-medium">Opening</th>
            <th className="py-1 text-right font-medium">Money in</th>
            <th className="py-1 text-right font-medium">Money out</th>
            <th className="py-1 text-right font-medium">Closing</th>
          </tr>
        </thead>
        <tbody>
          {accounts.map((a) => (
            <tr key={a.id} className={cn('border-b', forPrint ? 'border-neutral-300' : 'border-border', !a.isActive && 'opacity-60')}>
              <td className="py-1">
                {a.name}
                <span className="ml-1 text-[11px] text-muted-foreground">
                  {[a.type === 'bank' ? [a.bankName, a.accountNo].filter(Boolean).join(' · ') : 'cash', a.shared ? (a.campusShare ? "all campuses: this campus's part" : 'all campuses') : null].filter(Boolean).join(' · ')}
                </span>
              </td>
              <td className="py-1 text-right tabular-nums">{rupees(a.opening)}</td>
              <td className="py-1 text-right tabular-nums">{rupees(a.moneyIn)}</td>
              <td className="py-1 text-right tabular-nums">{rupees(a.moneyOut)}</td>
              <td className={cn('py-1 text-right font-semibold tabular-nums', !forPrint && a.closing < 0 && 'text-red-600 dark:text-red-400')}>{rupees(a.closing)}</td>
            </tr>
          ))}
          <tr className="font-semibold">
            <td className="py-1">Total</td>
            <td className="py-1 text-right tabular-nums">{rupees(total('opening'))}</td>
            <td className="py-1 text-right tabular-nums">{rupees(total('moneyIn'))}</td>
            <td className="py-1 text-right tabular-nums">{rupees(total('moneyOut'))}</td>
            <td className="py-1 text-right tabular-nums">{rupees(total('closing'))}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-1 text-[11px] text-muted-foreground">Money in / out include transfers between the accounts; the day book in Cash &amp; bank lists every entry.</p>
    </div>
  )
}
