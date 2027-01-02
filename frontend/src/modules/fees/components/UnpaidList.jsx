import { useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText, classNameText } from '@/modules/homework/utils/labels'
import { useClasses } from '@/modules/classes/hooks/useClasses'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { listFeeChallansService } from '../services/feeOffice.service'
import { periodOf, rupees } from '../utils/feeFormat'

const STATUSES = [
  { value: 'open', label: 'Not paid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'partial', label: 'Part paid' },
  { value: 'paid', label: 'Paid' },
  { value: 'all', label: 'All' },
]
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Collect fee, under the search: the students who have not paid (by default), with filters for
// class, month and status. Clicking one opens their account.
// onRows(rows) hands the shown challans to the page ("Receive from the list"); refresh reloads.
export default function UnpaidList({ campusId, sessionId, onPick, selectedId, onRows, refresh = 0, hideRows = false }) {
  const { classes, fetchClasses } = useClasses(campusId, sessionId)
  useEffect(() => { if (campusId && sessionId) fetchClasses() }, [campusId, sessionId]) // eslint-disable-line react-hooks/exhaustive-deps
  const now = new Date()
  const [status, setStatus] = useState('open')
  const [classId, setClassId] = useState('all')
  const [period, setPeriod] = useState('all') // 'all' or 'm-y'
  const periods = useMemo(() => {
    const out = []
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      out.push({ value: `${d.getMonth() + 1}-${d.getFullYear()}`, label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}` })
    }
    return out
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [m, y] = period === 'all' ? [null, null] : period.split('-').map(Number)
  // collect: what is collected in this session (promoted students are left out of the old one; their
  // old unpaid months come with the new session's)
  const params = {
    sessionId, limit: 500, collect: true,
    ...(status !== 'all' ? { status } : {}),
    ...(classId !== 'all' ? { classGroupId: classId } : {}),
    ...(m ? { month: m, year: y } : {}),
  }
  const q = useFeeQuery(`${campusId}|unpaid|${JSON.stringify(params)}|${refresh}`, () => listFeeChallansService(campusId, params))
  const rows = q.data?.data ?? []
  useEffect(() => { onRows?.(q.data ? q.data.data ?? [] : null, { classId, period, status, periodLabel: periods.find((p) => p.value === period)?.label ?? null, className: classes.find((c) => c.id === classId)?.name ?? null }) }, [q.data]) // eslint-disable-line react-hooks/exhaustive-deps
  const total = rows.reduce((s, c) => s + (c.balance ?? 0), 0)

  return (
    <div className={hideRows ? 'flex flex-wrap items-center gap-2' : 'space-y-2 rounded-xl border border-border p-2'}>
      <div className={hideRows ? 'grid w-full grid-cols-3 gap-1 sm:w-[26rem]' : 'grid grid-cols-3 gap-1'}>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-8 text-xs"><SelectValue>{(v) => STATUSES.find((s) => s.value === v)?.label}</SelectValue></SelectTrigger>
          <SelectContent>{STATUSES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={String(classId)} onValueChange={(v) => setClassId(v === 'all' ? 'all' : Number(v))}>
          <SelectTrigger className="h-8 text-xs"><SelectValue>{(v) => (v === 'all' ? 'All classes' : <RichText text={classNameText(classes.find((c) => String(c.id) === v)?.name)} ordinal />)}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All classes</SelectItem>
            {classes.map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger className="h-8 text-xs"><SelectValue>{(v) => (v === 'all' ? 'Any month' : periods.find((p) => p.value === v)?.label)}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any month</SelectItem>
            {periods.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <p className={hideRows ? 'px-1 text-sm text-muted-foreground' : 'px-1 text-[11px] text-muted-foreground'}>
        {q.data ? `${q.data.total} challan(s)${status !== 'paid' && total > 0 ? ` · ${rupees(total)} owed` : ''}${q.data.total > rows.length ? ` · first ${rows.length} shown` : ''}` : ''}
      </p>
      {q.loading && !hideRows && <Skeleton className="h-40 w-full" />}
      {!hideRows && <div className="max-h-[55vh] overflow-y-auto">
        {rows.map((c) => (
          <button key={c.id} type="button" onClick={() => onPick({ enrollmentId: c.enrollmentId })}
            className={cn('flex w-full items-center gap-2 border-b border-border px-2 py-1.5 text-left last:border-b-0 hover:bg-accent/40',
              selectedId === c.enrollmentId && 'bg-accent/60')}>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{c.student?.fullName}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                <RichText text={classLabelText(c.class?.className, c.class?.sectionName)} ordinal /> · {periodOf(c)}{c.fromSession ? ` · old dues (${c.fromSession})` : ''}{c.familyNo ? ` · ${c.familyNo}` : ''}
              </p>
            </div>
            <span className={cn('shrink-0 text-xs font-semibold', c.balance > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600')}>
              {c.balance > 0 ? rupees(c.balance) : 'Paid'}
            </span>
          </button>
        ))}
        {q.data && !rows.length && <p className="px-2 py-4 text-center text-xs text-muted-foreground">Nobody here.</p>}
      </div>}
    </div>
  )
}
