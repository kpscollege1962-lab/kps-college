import { Link } from 'react-router'
import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { SortHead } from '@/components/ui/sort-head'
import { useTableSort } from '@/hooks/useTableSort'
import ReportTitle from '@/components/print/ReportTitle'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'
import { wrongNumbersService } from '../services/messages.service'

const EMPTY = []

// Parents (and staff) whose number cannot be used: nobody there gets a WhatsApp message until the
// number is corrected in the student's / staff member's details.
export default function WrongNumbersTab({ scope }) {
  const q = useFeeQuery(`wrong-numbers|${scope.campusId ?? 'all'}`, () => wrongNumbersService(scope.campusId))
  const printer = usePrintJob()
  const branding = useSheetBranding(scope.campusId ?? scope.campuses?.[0]?.id)
  const d = q.data
  const students = useTableSort(d?.students ?? EMPTY, {
    student: (r) => r.student, class: (r) => r.class, name: (r) => r.name, phone: (r) => r.phone, problem: (r) => r.problem,
  })
  if (q.loading) return <Skeleton className="h-64 w-full rounded-2xl" />
  if (q.error) return <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>

  const print = () => printer.print(
    <div className="fee-page report-print text-black">
      <ReportTitle titleUrl={branding.titleUrl} branding={branding} campusName={scope.campusId ? scope.campusName(scope.campusId) : 'Both campuses'} />
      <h2 className="mb-2 text-base font-bold">Phone numbers to correct</h2>
      <table className="w-full border-collapse">
        <thead><tr>{['#', 'Student', 'Father', 'Class', 'Contact', 'Number now', 'Problem', 'Correct number'].map((h) => <th key={h} className="border border-black px-1 text-left">{h}</th>)}</tr></thead>
        <tbody>
          {students.rows.map((r, i) => (
            <tr key={r.studentId}>
              {[i + 1, r.student, r.father, r.class, r.name, r.phone, r.problem].map((v, n) => <td key={n} className="border border-black px-1 py-1">{v ?? ''}</td>)}
              <td className="w-40 border border-black" />
            </tr>
          ))}
        </tbody>
      </table>
    </div>,
    'portrait',
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {d.students.length
            ? <>{d.students.length} of {d.checked} students have no usable number, so their parents get no WhatsApp message. Open the student and correct the contact.</>
            : <>All {d.checked} students have a usable number.</>}
        </p>
        {d.students.length > 0 && <Button type="button" size="sm" variant="outline" disabled={printer.printing} onClick={print}><Printer className="mr-1 size-4" />Print</Button>}
      </div>
      {d.students.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <SortHead sort={students} k="student" className="px-2 py-2">Student</SortHead>
                <SortHead sort={students} k="class" className="px-2 py-2">Class</SortHead>
                <SortHead sort={students} k="name" className="px-2 py-2">Contact</SortHead>
                <SortHead sort={students} k="phone" className="px-2 py-2">Number now</SortHead>
                <SortHead sort={students} k="problem" className="px-2 py-2">Problem</SortHead>
              </tr>
            </thead>
            <tbody>
              {students.rows.map((r) => (
                <tr key={r.studentId} className="border-t border-border">
                  <td className="px-2 py-1.5"><Link to={`/portal/students/${r.studentId}`} className="font-medium text-primary hover:underline">{r.student}</Link><span className="block text-xs text-muted-foreground">{r.father}</span></td>
                  <td className="px-2 py-1.5">{r.class || '—'}</td>
                  <td className="px-2 py-1.5">{r.name}</td>
                  <td className="px-2 py-1.5">{r.phone || '—'}</td>
                  <td className="px-2 py-1.5 text-red-700 dark:text-red-300">{r.problem}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {d.staff.length > 0 && (
        <div>
          <h2 className="mb-1 text-sm font-semibold">Staff ({d.staff.length})</h2>
          <ul className="flex flex-wrap gap-2 text-sm">
            {d.staff.map((r) => (
              <li key={r.staffId}><Link to={`/portal/staff/${r.staffId}${r.campusId ? `?campus=${r.campusId}` : ''}`} className="block rounded-lg border border-border px-2 py-1 hover:bg-accent/40">
                {r.name}<span className="block text-xs text-muted-foreground">{r.phone ? `${r.phone}: ` : ''}{r.problem}{r.email ? ', has an email' : ''}</span></Link></li>
            ))}
          </ul>
        </div>
      )}
      {printer.portal}
    </div>
  )
}
