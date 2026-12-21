import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { myPayslipsService } from '../services/finance.service'
import { RUN_STATUS, rupees, longDate } from '../utils/financeFormat'
import { Pill, Empty } from '../components/Bits'
import { printDesignService } from '@/modules/cards/services/cards.service'
import { resolvePrintDesign } from '@/modules/cards/hooks/usePrintDesign'
import { payslipsNode } from '../components/payslipPrint'

// Staff → My payslips: approved and paid payrolls, newest first, printable.
export default function MyPayslipsPage() {
  const { data, error, loading } = useFeeQuery('my-payslips', () => myPayslipsService())
  const { print, portal } = usePrintJob()
  const slips = data?.payslips ?? []
  // the payslip design of the campus that paid it (none chosen = the ready-made payslip)
  const printSlip = async (s) => {
    const r = s.campusId ? await printDesignService(s.campusId, 'payslip') : null
    const tpl = r?.success ? { ...r.data, design: resolvePrintDesign(r.data, 'payslip') } : null
    print(payslipsNode(tpl, [{ ...s, staffName: data.staffName }]))
  }
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My payslips</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">Your monthly pay once the office has approved the payroll.</p>
      </div>
      {loading && <Skeleton className="h-40 w-full rounded-2xl" />}
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {data && !data.staffName && <Empty>Payslips are for staff accounts.</Empty>}
      {data?.staffName && slips.length === 0 && <Empty>No payslips yet.</Empty>}
      <div className="space-y-2">
        {slips.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3">
            <div className="mr-auto">
              <p className="font-semibold">{s.period}</p>
              <p className="text-xs text-muted-foreground">Gross {rupees(s.gross)} · deductions {rupees(s.totalDeductions)}{s.paidDate ? ` · paid ${longDate(s.paidDate)}` : ''}</p>
            </div>
            <Pill meta={RUN_STATUS[s.status]} />
            <p className="text-lg font-bold tabular-nums">{rupees(s.net)}</p>
            <Button type="button" size="sm" variant="outline" onClick={() => printSlip(s)}>
              <Printer className="mr-1.5 size-3.5" />Print
            </Button>
          </div>
        ))}
      </div>
      {portal}
    </div>
  )
}
