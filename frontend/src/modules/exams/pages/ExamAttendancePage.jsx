import { useOutletContext } from 'react-router'
import { Phone, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { absenteesService } from '../services/exams.service'
import { longDate, shortDate } from '../utils/examFormat'
import { Empty } from '../components/Bits'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'
import ReportTitle from '@/components/print/ReportTitle'

// Examination → Exam attendance: TODAY's papers only. Nobody takes attendance twice: it comes from
// the daily register the form master already takes (Absent / Leave there = absent in the day's
// papers), unless a paper's award list says otherwise. With a parent's phone, which registers are
// not taken yet, printable.
const SOURCE = { register: 'Daily register', award_list: 'Award list' }
export default function ExamAttendancePage() {
  const { campusId, exam, printer, branding } = useOutletContext()
  const q = useFeeQuery(exam ? `${campusId}|abs|${exam.id}` : null, () => absenteesService(campusId, exam.id))
  const sort = useTableSort(q.data?.rows, {
    date: (r) => r.date, subject: (r) => r.subject, cls: (r) => `${r.className} ${r.sectionName ?? ''}`, roll: (r) => r.rollNo,
    name: (r) => r.student.fullName, father: (r) => r.student.fatherName, phone: (r) => r.contact?.phone, remarks: (r) => r.remarks,
    source: (r) => SOURCE[r.source],
  })
  const registers = q.data?.registers ?? []
  const taken = registers.filter((r) => r.status)
  const missing = registers.filter((r) => !r.status)
  const rows = sort.rows // the print follows the order chosen on screen
  if (!exam) return null

  const table = (printing) => {
    const c = printing ? 'border border-black px-1.5 py-1' : 'px-3 py-2'
    return (
      <table className={printing ? 'w-full border-collapse text-xs' : 'w-full text-sm'}>
        <thead>
          <tr className={printing ? '' : 'border-b border-border text-left text-xs text-muted-foreground'}>
            {[['date', 'Date'], ['subject', 'Subject'], ['cls', 'Class'], ['roll', 'Roll'], ['name', 'Student'], ['father', "Father's name"], ['phone', 'Parent phone'], ['remarks', 'Reason'], ['source', 'From']].map(([k, h]) => <SortHead key={k} sort={printing ? null : sort} k={k} className={`${c} text-left font-medium`}>{h}</SortHead>)}
          </tr>
        </thead>
        <tbody className={printing ? '' : 'divide-y divide-border'}>
          {rows.map((r) => (
            <tr key={`${r.paperId}-${r.enrollmentId}`}>
              <td className={`${c} whitespace-nowrap`}>{shortDate(r.date)}</td>
              <td className={c}>{r.subject}</td>
              <td className={`${c} whitespace-nowrap`}><RichText text={classLabelText(r.className, r.sectionName)} ordinal /></td>
              <td className={`${c} font-mono text-xs`}>{r.rollNo ?? ''}</td>
              <td className={`${c} font-medium`}>{r.student.fullName}</td>
              <td className={c}>{r.student.fatherName}</td>
              <td className={c}>
                {r.contact?.phone ? (printing ? r.contact.phone : (
                  <a href={`tel:${r.contact.phone}`} className="inline-flex items-center gap-1 text-primary hover:underline"><Phone className="size-3" />{r.contact.phone}</a>
                )) : '—'}
              </td>
              <td className={c}>{r.remarks ?? ''}</td>
              <td className={`${c} whitespace-nowrap text-xs`}>{SOURCE[r.source] ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <p className="text-sm text-muted-foreground">
          Today{q.data?.date ? ` · ${longDate(q.data.date)}` : ''}: {rows.length} student(s) absent in today&apos;s papers, from the daily registers the form masters take (and the award lists).
        </p>
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!rows.length}
          onClick={() => printer.print(
            <div className="fee-page report-print bg-white text-black" style={{ width: '194mm' }}>
              <ReportTitle titleUrl={branding.titleUrl} maxHeight="26mm" className="mb-2" />
              <h1 className="mb-2 text-center text-lg font-bold uppercase">Absent Students · {exam.name}</h1>
              <p className="mb-2 text-center text-sm">{q.data?.date ? longDate(q.data.date) : ''}</p>
              {table(true)}
            </div>, 'portrait')}>
          <Printer className="mr-1 size-3.5" />Print
        </Button>
      </div>
      {registers.length > 0 && (
        <div className={`rounded-2xl border px-4 py-2.5 text-sm ${missing.length ? 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30' : 'border-border bg-card'}`}>
          <p className="font-medium">Daily registers today: {taken.length} of {registers.length} class{registers.length === 1 ? '' : 'es'} taken</p>
          {missing.length > 0 && (
            <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">
              Not taken yet (their absentees cannot show until the form master marks the register):{' '}
              {missing.map((r, i) => <span key={`${r.classGroupId}-${r.sectionId}`}>{i ? ', ' : ''}<RichText text={classLabelText(r.className, r.sectionName)} ordinal /></span>)}
            </p>
          )}
          {taken.some((r) => r.status === 'draft') && <p className="mt-0.5 text-xs text-muted-foreground">Some registers are saved but not submitted yet; their marks are used as they are.</p>}
        </div>
      )}
      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !rows.length && <Empty>No student is marked absent in today&apos;s papers (or there is no paper today).</Empty>}
      {rows.length > 0 && <div className="overflow-x-auto rounded-2xl border border-border bg-card">{table(false)}</div>}
    </div>
  )
}
