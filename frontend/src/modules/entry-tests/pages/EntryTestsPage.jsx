import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useAbility } from '@casl/react'
import { Plus } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useFeeCampus } from '@/modules/fees/hooks/useFeeCampus'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { listEntryTestsService } from '../services/entryTests.service'
import { TEST_STATUS, fmtDate, rupees } from '../utils/entryFormat'
import TestDialog from '../components/TestDialog'

// Examination → Entry Tests Record: the admission tests of the campus. Open one to register
// applicants, enter marks, see the merit list and admit.
export default function EntryTestsPage() {
  const ability = useAbility(AbilityContext)
  const navigate = useNavigate()
  const { campusId, canPick, campuses, pickCampus } = useFeeCampus()
  const q = useFeeQuery(campusId ? `${campusId}|entry-tests` : null, () => listEntryTestsService(campusId))
  const [creating, setCreating] = useState(false)
  const campusQuery = canPick && campusId ? `?campus=${campusId}` : ''

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Entry tests</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Admission tests: applicants, roll number slips, marks, merit list and admission.</p>
        </div>
        <div className="flex items-center gap-2">
          {canPick && campuses.length > 0 && (
            <Select value={campusId ? String(campusId) : ''} onValueChange={(v) => pickCampus(v)}>
              <SelectTrigger className="h-8 w-44"><SelectValue>{(v) => campuses.find((c) => String(c.id) === v)?.name ?? 'Campus'}</SelectValue></SelectTrigger>
              <SelectContent>{campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          )}
          {ability.can('create', 'EntryTest') && (
            <Button type="button" size="sm" onClick={() => setCreating(true)} disabled={!q.data?.sessions?.length}><Plus className="mr-1 size-3.5" />New entry test</Button>
          )}
        </div>
      </div>
      {!campusId && <p className="text-sm text-muted-foreground">Choose a campus.</p>}
      {q.loading && <Skeleton className="h-40 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !q.data.sessions.length && <Alert><AlertDescription>Add an upcoming (or active) academic session first: applicants are admitted into its classes.</AlertDescription></Alert>}
      {q.data && !q.data.tests.length && (
        <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">No entry tests yet.</div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {(q.data?.tests ?? []).map((t) => (
          <button key={t.id} type="button" onClick={() => navigate(`/portal/entry-tests/${t.id}${campusQuery}`)}
            className="space-y-2 rounded-2xl border border-border bg-card p-4 text-left hover:border-primary/50">
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold">{t.name}</p>
              <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium', TEST_STATUS[t.status].className)}>{TEST_STATUS[t.status].label}</span>
            </div>
            <p className="text-xs text-muted-foreground">{fmtDate(t.testDate)} · for session {t.sessionName} · fee {rupees(t.feeAmount)}</p>
            <p className="text-sm">{t.applicants} applicant(s) · {t.admitted} admitted</p>
          </button>
        ))}
      </div>
      {creating && (
        <TestDialog target={{}} campusId={campusId} sessions={q.data?.sessions ?? []} onClose={() => setCreating(false)}
          onSaved={(t) => { q.reload(); if (t?.id) navigate(`/portal/entry-tests/${t.id}${campusQuery}`) }} />
      )}
    </div>
  )
}
