import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { Paperclip } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toLocalDateString } from '@/lib/dateUtils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { DatePicker } from '@/components/ui/date-picker'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { listMyHomeworkService } from '../services/myHomework.service'
import { STATE, addDays, dateHeading, dueText } from '../utils/homeworkState'
import HandIn from '../components/HandIn'

const TABS = [
  { value: 'todo', label: 'To do' },
  { value: 'all', label: 'All work' },
]

// Student → My homework. "To do": homework not handed in yet (soonest due first, the overdue ones
// too). "All work": classwork and homework by the day it was given, for a date range and subject.
// Homework is handed in as a photo / PDF / Word file; the teacher ticks it as checked.
// URL: tab, from, to, subject (refresh keeps the view).
export default function MyHomeworkPage() {
  const [params, setParams] = useSearchParams()
  const today = toLocalDateString()
  const tab = params.get('tab') === 'all' ? 'all' : 'todo'
  const to = params.get('to') || today
  const from = params.get('from') || addDays(to, -6)
  const subject = params.get('subject') || 'all'

  const set = (patch) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === undefined || v === '') next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }

  const query = tab === 'todo'
    ? { view: 'todo' }
    : { view: 'all', from, to, ...(subject !== 'all' ? { subjectId: subject } : {}) }
  const key = JSON.stringify(query)
  const list = useFeeQuery(key, () => listMyHomeworkService(query))
  const data = list.data
  const summary = data?.summary
  const subjects = data?.subjects ?? []

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My homework</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Classwork and homework from your teachers. Hand in homework as a photo, PDF or Word file.
        </p>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Count label="Due today" value={summary.dueToday} tone={summary.dueToday ? 'sky' : null} />
          <Count label="To do" value={summary.todo} tone={summary.todo ? 'sky' : null} />
          <Count label="Not handed in (late)" value={summary.overdue} tone={summary.overdue ? 'red' : null} />
          <Count label="Handed in · checked" value={`${summary.submitted + summary.checked} · ${summary.checked}`} />
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <div className="inline-flex rounded-lg border border-border p-0.5">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => set({ tab: t.value === 'todo' ? null : t.value })}
              className={cn(
                'rounded-md px-3 py-1 text-sm font-medium transition-colors',
                tab === t.value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t.label}
              {t.value === 'todo' && summary && summary.todo + summary.overdue > 0 && (
                <span className="ml-1.5 rounded-full bg-background/25 px-1.5 text-xs">{summary.todo + summary.overdue}</span>
              )}
            </button>
          ))}
        </div>

        {tab === 'all' && (
          <>
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">From</p>
              <DatePicker value={from} onChange={(v) => v && set({ from: v })} className="w-40" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">To</p>
              <DatePicker value={to} onChange={(v) => v && set({ to: v })} className="w-40" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">Subject</p>
              <Select value={subject} onValueChange={(v) => set({ subject: v === 'all' ? null : v })}>
                <SelectTrigger className="w-44">
                  <SelectValue>{(v) => (v === 'all' ? 'All subjects' : subjects.find((s) => String(s.id) === v)?.name ?? 'Subject')}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All subjects</SelectItem>
                  {subjects.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-1">
              <Button type="button" size="sm" variant="outline" onClick={() => set({ from: today, to: today })}>Today</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => set({ from: null, to: null })}>Last 7 days</Button>
            </div>
          </>
        )}
      </div>

      {list.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {list.error && <Alert variant="destructive"><AlertDescription>{list.error}</AlertDescription></Alert>}
      {data && tab === 'todo' && <TodoList items={data.items} today={data.today} onChanged={list.reload} />}
      {data && tab === 'all' && <AllWork data={data} onChanged={list.reload} />}
    </div>
  )
}

function Count({ label, value, tone }) {
  return (
    <div className={cn(
      'rounded-xl border px-3 py-2',
      tone === 'sky' && 'border-sky-300 bg-sky-50 dark:border-sky-900 dark:bg-sky-950/30',
      tone === 'red' && 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/30',
      !tone && 'border-border bg-card',
    )}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-bold">{value}</p>
    </div>
  )
}

function StatePill({ state }) {
  const meta = STATE[state]
  if (!meta) return null
  return <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium', meta.className)}>{meta.label}</span>
}

function WorkText({ item }) {
  return (
    <div className="space-y-1">
      {item.description && (
        <p dir="auto" className="whitespace-pre-wrap break-words text-sm"><RichText text={item.description} /></p>
      )}
      {item.attachment && (
        <a href={item.attachment.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
          <Paperclip className="size-3" />{item.attachment.name || 'Attached file'}
        </a>
      )}
      {!item.description && !item.attachment && <p className="text-sm text-muted-foreground">—</p>}
    </div>
  )
}

const subjectLine = (item) => (
  <>
    <span className="font-semibold">{item.subject?.name ?? 'Subject'}</span>
    {item.teacher && <span className="text-muted-foreground"> · <RichText text={item.teacher} /></span>}
    {item.type === 'special' && (
      <span className="ml-2 rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-medium text-violet-800 dark:bg-violet-950/50 dark:text-violet-300">
        Special assignment
      </span>
    )}
  </>
)

function TodoList({ items, today, onChanged }) {
  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border py-14 text-center">
        <p className="text-sm font-medium">Nothing to hand in.</p>
        <p className="text-xs text-muted-foreground">New homework shows here as soon as your teacher posts it.</p>
      </div>
    )
  }
  return (
    <div className="space-y-2">
      {items.map((item) => (
        <div key={item.id} className={cn('space-y-2 rounded-2xl border bg-card p-4', item.state === 'overdue' ? 'border-red-300 dark:border-red-900' : 'border-border')}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="min-w-0">{subjectLine(item)}</p>
            <div className="flex items-center gap-2">
              <span className={cn('text-xs font-medium', item.state === 'overdue' ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground')}>
                {dueText(item.dueDate, today)}
              </span>
              <StatePill state={item.state} />
            </div>
          </div>
          <WorkText item={item} />
          <HandIn item={item} onChanged={onChanged} />
        </div>
      ))}
    </div>
  )
}

// Every piece of work in the range, by the day it was given, then by subject (classwork and
// homework of one subject together, like the class diary).
function AllWork({ data, onChanged }) {
  const days = useMemo(() => {
    const byDay = new Map()
    for (const item of data.items) {
      if (!byDay.has(item.assignedDate)) byDay.set(item.assignedDate, new Map())
      const bySubject = byDay.get(item.assignedDate)
      const k = `${item.subject?.id}-${item.teacher}`
      if (!bySubject.has(k)) bySubject.set(k, { key: k, first: item, classwork: [], homework: [], special: [] })
      bySubject.get(k)[item.type]?.push(item)
    }
    return [...byDay.entries()].map(([date, subjects]) => ({ date, subjects: [...subjects.values()] }))
  }, [data.items])

  if (days.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border py-14 text-center text-sm text-muted-foreground">
        No classwork or homework was given on these dates.
      </div>
    )
  }
  return (
    <div className="space-y-5">
      {days.map((d) => (
        <section key={d.date} className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">{dateHeading(d.date, data.today)}</h2>
          <div className="grid gap-2 lg:grid-cols-2">
            {d.subjects.map((s) => (
              <div key={s.key} className="overflow-hidden rounded-2xl border border-border bg-card">
                <p className="border-b border-border px-4 py-2 text-sm">{subjectLine(s.first)}</p>
                <div className="divide-y divide-border/60">
                  {s.classwork.map((item) => (
                    <Row key={item.id} label="Class work">
                      <WorkText item={item} />
                    </Row>
                  ))}
                  {[...s.homework, ...s.special].map((item) => (
                    <Row key={item.id} label={item.type === 'special' ? 'Special' : 'Home work'}>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className={cn('font-medium', item.state === 'overdue' ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground')}>
                          {dueText(item.dueDate, data.today)}
                        </span>
                        <StatePill state={item.state} />
                      </div>
                      <WorkText item={item} />
                      <HandIn item={item} onChanged={onChanged} />
                    </Row>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

function Row({ label, children }) {
  return (
    <div className="flex gap-3 px-4 py-2.5">
      <span className="w-20 shrink-0 pt-0.5 text-xs text-muted-foreground">{label}</span>
      <div className="min-w-0 flex-1 space-y-1.5">{children}</div>
    </div>
  )
}
