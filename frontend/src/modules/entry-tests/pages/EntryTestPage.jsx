import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { ArrowLeft, ChevronLeft, ChevronRight, Pencil } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useFeeCampus } from '@/modules/fees/hooks/useFeeCampus'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'
import { getEntryTestService, setEntryTestStatusService, listEntryTestsService } from '../services/entryTests.service'
import { STATUS_ORDER, TEST_STATUS, clock, fmtDate, rupees } from '../utils/entryFormat'
import TestDialog from '../components/TestDialog'
import SubjectsTab from '../components/SubjectsTab'
import ApplicantsTab from '../components/ApplicantsTab'
import MarksTab from '../components/MarksTab'
import MeritTab from '../components/MeritTab'

const TABS = [
  { value: 'applicants', label: 'Applicants' },
  { value: 'subjects', label: 'Subjects' },
  { value: 'marks', label: 'Marks' },
  { value: 'merit', label: 'Merit list & admission' },
]
const NEXT_LABEL = { closed: 'Close registration (test taken)', declared: 'Declare result' }

// One entry test: status bar (open -> closed -> declared) and tabs (?tab=).
export default function EntryTestPage() {
  const { testId } = useParams()
  const navigate = useNavigate()
  const ability = useAbility(AbilityContext)
  const { campusId, canPick } = useFeeCampus()
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'applicants'
  const q = useFeeQuery(campusId ? `${campusId}|entry-test|${testId}` : null, () => getEntryTestService(campusId, Number(testId)))
  const sessionsQ = useFeeQuery(campusId ? `${campusId}|entry-tests` : null, () => listEntryTestsService(campusId))
  const test = q.data?.test
  const printer = usePrintJob()
  const branding = useSheetBranding(campusId)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const canManage = ability.can('update', 'EntryTest')
  const campusQuery = canPick && campusId ? `?campus=${campusId}` : ''

  const setTab = (v) => {
    const next = new URLSearchParams(params)
    next.set('tab', v)
    next.delete('class')
    setParams(next, { replace: true })
  }
  const move = async (status) => {
    setBusy(true)
    const result = await setEntryTestStatusService(campusId, test.id, { status })
    setBusy(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(TEST_STATUS[status].label)
    q.reload()
  }

  if (!campusId) return <p className="text-sm text-muted-foreground">Choose a campus.</p>
  if (q.loading) return <Skeleton className="h-64 w-full rounded-2xl" />
  if (q.error) return <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>
  if (!test) return null
  const idx = STATUS_ORDER.indexOf(test.status)
  const ctx = { campusId, test, reload: q.reload, printer, branding, can: (a, s) => ability.can(a, s) }

  return (
    <div className="space-y-4">
      <Button type="button" size="sm" variant="ghost" onClick={() => navigate(`/portal/entry-tests${campusQuery}`)}><ArrowLeft className="mr-1 size-3.5" />All entry tests</Button>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-border bg-card px-4 py-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-lg font-semibold">
            {test.name}
            <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', TEST_STATUS[test.status].className)}>{TEST_STATUS[test.status].label}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            {fmtDate(test.testDate)}{test.startTime ? ` at ${clock(test.startTime)}` : ''}{test.venue ? ` · ${test.venue}` : ''} · for session {test.sessionName} · fee {rupees(test.feeAmount)} · pass {test.passPercent}%
          </p>
        </div>
        {canManage && (
          <div className="ml-auto flex flex-wrap gap-1">
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(true)}><Pencil className="mr-1 size-3.5" />Edit</Button>
            {idx > 0 && (
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => move(STATUS_ORDER[idx - 1])}>
                <ChevronLeft className="mr-0.5 size-3.5" />Back to {TEST_STATUS[STATUS_ORDER[idx - 1]].label.toLowerCase()}
              </Button>
            )}
            {idx < STATUS_ORDER.length - 1 && (
              <Button type="button" size="sm" disabled={busy} onClick={() => move(STATUS_ORDER[idx + 1])}>
                {NEXT_LABEL[STATUS_ORDER[idx + 1]]}<ChevronRight className="ml-0.5 size-3.5" />
              </Button>
            )}
          </div>
        )}
      </div>

      <nav className="flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map((t) => (
          <button key={t.value} type="button" onClick={() => setTab(t.value)}
            className={cn('-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm', tab === t.value ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'subjects' && <SubjectsTab {...ctx} />}
      {tab === 'applicants' && <ApplicantsTab {...ctx} />}
      {tab === 'marks' && <MarksTab {...ctx} />}
      {tab === 'merit' && <MeritTab {...ctx} />}
      {printer.portal}

      {editing && (
        <TestDialog target={test} campusId={campusId} sessions={sessionsQ.data?.sessions ?? []} onClose={() => setEditing(false)}
          onSaved={(t) => (t ? q.reload() : navigate(`/portal/entry-tests${campusQuery}`))} />
      )}
    </div>
  )
}
