import { useEffect, useState, useRef } from 'react'
import { Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { parseLocalDate } from '@/lib/dateUtils'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { getStatusListReportService } from '../services/attendanceReports.service'
import { statusMeta } from '../utils/attendanceStatus'
import ParentContacts from './ParentContacts'
import '../styles/attendance-report-print.css'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'
import ReportTitle from '@/components/print/ReportTitle'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { domReportNode } from '@/components/print/domReport'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'

const ORDER = { absent: 0, leave: 1, late: 2 }

// "22 Dec" from "2026-12-22"
const dayMonth = (d) => parseLocalDate(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const SHORT = { absent: 'A', leave: 'Lv', late: 'L' }
const EARLIER_SHOWN = 5

// Every student not present on `date` across the campus (submitted registers only), with the
// reason, the parent / guardian numbers and the student's record this session (submitted
// registers up to `date`): days absent in a row, this month, this session, the earlier days not
// present. Printable.
export default function AbsenteesList({ campusId, sessionId, date, reloadKey }) {
  const branding = useSheetBranding(campusId)
  const printer = usePrintJob()
  const printRef = useRef(null)
  const printReport = () => {
    if (printRef.current) printer.print(domReportNode(printRef.current, { titleUrl: branding.titleUrl, branding, campusName: branding.campusName }), 'landscape')
  }
  const key = campusId && sessionId && date ? `${campusId}|${sessionId}|${date}|${reloadKey ?? ''}` : null
  const [state, setState] = useState({ key: null, rows: [], error: null })

  useEffect(() => {
    if (!key) return undefined
    let alive = true
    getStatusListReportService(campusId, { sessionId, dateFrom: date, dateTo: date, statuses: ['absent', 'late', 'leave'], withHistory: true })
      .then((result) => {
        if (!alive) return
        setState(result.success
          ? { key, rows: result.data.records ?? [], error: null }
          : { key, rows: [], error: result.message })
      })
    return () => { alive = false }
  }, [key, campusId, sessionId, date])

  const [open, setOpen] = useState(() => new Set()) // students whose whole earlier list is shown
  const sort = useTableSort([...state.rows].sort((a, b) => (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9)), {
    cls: (r) => `${r.className ?? ''} ${r.sectionName ?? ''}`, name: (r) => r.studentName, status: (r) => ORDER[r.status] ?? 9, reason: (r) => r.remarks,
    inRow: (r) => -(r.history?.consecutive ?? 0), month: (r) => -(r.history?.month.absent ?? 0), session: (r) => -(r.history?.session.absent ?? 0),
  })

  if (state.key !== key) return <Skeleton className="h-48 w-full rounded-2xl" />
  if (state.error) return <Alert variant="destructive"><AlertDescription>{state.error}</AlertDescription></Alert>

  const rows = sort.rows
  const longRun = rows.filter((r) => (r.history?.consecutive ?? 0) >= 3).length
  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border py-14 text-center text-sm text-muted-foreground">
        No absent, late or on-leave students in the submitted attendance for this day.
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {printer.portal}
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs text-muted-foreground">
          {rows.length} student(s) not present
          {longRun > 0 && <span className="font-semibold text-red-700 dark:text-red-400"> · {longRun} absent 3 or more days in a row</span>}
          {' '}· counts from the submitted registers of this session
        </p>
        <Button className="ml-auto" type="button" variant="outline" size="sm" onClick={printReport}>
          <Printer className="mr-1.5 size-3.5" />Print
        </Button>
      </div>
      <div className="attendance-report-print-target absentees-print space-y-2" ref={printRef}>
        <ReportTitle titleUrl={branding.titleUrl} branding={branding} className="hidden print:block" />
        <h2 className="hidden text-lg font-bold print:block">
          Absent students · {parseLocalDate(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        </h2>
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <SortHead sort={sort} k="cls" className="px-3 py-2 font-medium">Class</SortHead>
                <SortHead sort={sort} k="name" className="px-3 py-2 font-medium">Student</SortHead>
                <SortHead sort={sort} k="status" className="px-3 py-2 font-medium">Status</SortHead>
                <SortHead sort={sort} k="reason" className="px-3 py-2 font-medium">Reason</SortHead>
                <SortHead sort={sort} k="inRow" className="px-3 py-2 font-medium">In a row</SortHead>
                <SortHead sort={sort} k="month" className="px-3 py-2 font-medium">This month</SortHead>
                <SortHead sort={sort} k="session" className="px-3 py-2 font-medium">This session</SortHead>
                <th className="px-3 py-2 font-medium">Earlier records</th>
                <th className="px-3 py-2 font-medium">Parent / guardian</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => {
                const meta = statusMeta(r.status)
                return (
                  <tr key={r.recordId} className={cn(meta?.row)}>
                    <td className="whitespace-nowrap px-3 py-2 font-medium">
                      <RichText text={classLabelText(r.className, r.sectionName)} ordinal />
                    </td>
                    <td className="px-3 py-2">
                      <p className={cn('font-medium', r.status === 'absent' && 'text-red-700 dark:text-red-400')}>{r.studentName}</p>
                      <p className="text-[11px] text-muted-foreground">
                        <span className="font-mono">GR {r.grNo}</span>
                        {r.fatherName && <span className="block">s/o {r.fatherName}</span>}
                      </p>
                    </td>
                    <td className="px-3 py-2">
                      <span className={cn('rounded-md px-2 py-0.5 text-xs font-semibold', meta?.badge)}>{meta?.label}</span>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {r.remarks || <span className="italic text-muted-foreground">No reason given</span>}
                    </td>
                    <InRow h={r.history} />
                    <Counts c={r.history?.month} />
                    <Counts c={r.history?.session} />
                    <td className="px-3 py-2">
                      <Earlier list={r.history?.earlier ?? []} all={open.has(r.recordId)}
                        onToggle={() => setOpen((s) => { const n = new Set(s); if (n.has(r.recordId)) n.delete(r.recordId); else n.add(r.recordId); return n })} />
                    </td>
                    <td className="px-3 py-2"><ParentContacts contacts={r.contacts} fatherName={r.fatherName} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

// days absent in a row, ending on this day (register days); 3 or more in red
function InRow({ h }) {
  const n = h?.consecutive ?? 0
  return (
    <td className="whitespace-nowrap px-3 py-2 text-xs">
      {n === 0 ? <span className="text-muted-foreground">—</span> : (
        <span className={cn('rounded-md px-1.5 py-0.5 font-semibold', n >= 3 ? 'bg-red-600 text-white' : n === 2 ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' : '')}>
          {n} day{n === 1 ? '' : 's'}
        </span>
      )}
    </td>
  )
}

// "4 absent of 9 days" + leave / late
function Counts({ c }) {
  if (!c) return <td className="px-3 py-2 text-xs text-muted-foreground">—</td>
  return (
    <td className="whitespace-nowrap px-3 py-2 text-xs">
      <span className={cn('font-semibold', c.absent > 0 && 'text-red-700 dark:text-red-400')}>{c.absent} absent</span>
      <span className="text-muted-foreground"> of {c.days} day{c.days === 1 ? '' : 's'}</span>
      {(c.leave > 0 || c.late > 0) && (
        <span className="block text-[11px] text-muted-foreground">{[c.leave ? `${c.leave} leave` : null, c.late ? `${c.late} late` : null].filter(Boolean).join(' · ')}</span>
      )}
    </td>
  )
}

// the earlier days this session the student was not present, newest first: "22 Dec A (fever)"
function Earlier({ list, all, onToggle }) {
  if (!list.length) return <span className="text-xs text-muted-foreground">None before</span>
  const shown = all ? list : list.slice(0, EARLIER_SHOWN)
  return (
    <div className="flex max-w-64 flex-wrap gap-1">
      {shown.map((x) => (
        <span key={x.date} title={x.remarks || undefined}
          className={cn('whitespace-nowrap rounded px-1.5 py-0.5 text-[11px]', statusMeta(x.status)?.badge)}>
          {dayMonth(x.date)} {SHORT[x.status] ?? ''}{x.remarks ? ` (${x.remarks})` : ''}
        </span>
      ))}
      {list.length > EARLIER_SHOWN && (
        <button type="button" onClick={onToggle} className="text-[11px] text-primary hover:underline print:hidden">
          {all ? 'Show less' : `+${list.length - EARLIER_SHOWN} more`}
        </button>
      )}
    </div>
  )
}
