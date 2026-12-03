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

// Examination → Exam attendance: TODAY's papers only: every student marked Absent (from the award
// lists), with a parent's phone. Printable.
export default function ExamAttendancePage() {
  const { campusId, exam, printer, branding } = useOutletContext()
  const q = useFeeQuery(exam ? `${campusId}|abs|${exam.id}` : null, () => absenteesService(campusId, exam.id))
  const rows = q.data?.rows ?? []
  if (!exam) return null

  const table = (printing) => {
    const c = printing ? 'border border-black px-1.5 py-1' : 'px-3 py-2'
    return (
      <table className={printing ? 'w-full border-collapse text-xs' : 'w-full text-sm'}>
        <thead>
          <tr className={printing ? '' : 'border-b border-border text-left text-xs text-muted-foreground'}>
            {['Date', 'Subject', 'Class', 'Roll', 'Student', "Father's name", 'Parent phone', 'Remarks'].map((h) => <th key={h} className={`${c} text-left font-medium`}>{h}</th>)}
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
          Today{q.data?.date ? ` · ${longDate(q.data.date)}` : ''}: {rows.length} student(s) absent in today&apos;s papers (from the award lists).
        </p>
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!rows.length}
          onClick={() => printer.print(
            <div className="fee-page bg-white text-black" style={{ width: '194mm' }}>
              {branding.titleUrl && <img src={branding.titleUrl} alt="" className="mb-2 w-full object-contain" style={{ maxHeight: '26mm' }} />}
              <h1 className="mb-2 text-center text-lg font-bold uppercase">Absent Students · {exam.name}</h1>
              <p className="mb-2 text-center text-sm">{q.data?.date ? longDate(q.data.date) : ''}</p>
              {table(true)}
            </div>, 'portrait')}>
          <Printer className="mr-1 size-3.5" />Print
        </Button>
      </div>
      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !rows.length && <Empty>No student is marked absent in today&apos;s papers (or there is no paper today).</Empty>}
      {rows.length > 0 && <div className="overflow-x-auto rounded-2xl border border-border bg-card">{table(false)}</div>}
    </div>
  )
}
