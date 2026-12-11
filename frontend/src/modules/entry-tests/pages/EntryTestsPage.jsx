import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useAbility } from '@casl/react'
import { Plus } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'
import CampusFilter from '@/shells/portal/components/CampusFilter'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { listEntryTestsService } from '../services/entryTests.service'
import { TEST_STATUS, fmtDate, rupees } from '../utils/entryFormat'
import TestDialog from '../components/TestDialog'

// Examination → Entry Tests Record: the admission tests of the campus. Open one to register
// applicants, enter marks, see the merit list and admit. Super Admin / School Admin may pick
// "Both campuses": each campus's tests in a block of their own (a test always belongs to one
// campus, so "New test" is asked per campus).
export default function EntryTestsPage() {
  const scope = useCampusScope({ allowAll: true })
  const list = scope.isAll ? scope.campuses : scope.campusId ? [{ id: scope.campusId, name: scope.campusName(scope.campusId) }] : []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Entry tests</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Admission tests: applicants, roll number slips, marks, merit list and admission.</p>
        </div>
        <CampusFilter scope={scope} />
      </div>
      {!list.length && <p className="text-sm text-muted-foreground">{scope.canPick ? 'Loading campuses…' : 'Choose a campus.'}</p>}
      {list.map((c) => <CampusTests key={c.id} campusId={c.id} campusName={c.name} both={scope.isAll} withCampus={scope.canPick} />)}
    </div>
  )
}

function CampusTests({ campusId, campusName, both, withCampus }) {
  const ability = useAbility(AbilityContext)
  const navigate = useNavigate()
  const q = useFeeQuery(`${campusId}|entry-tests`, () => listEntryTestsService(campusId))
  const [creating, setCreating] = useState(false)
  const campusQuery = withCampus ? `?campus=${campusId}` : ''
  const canCreate = ability.can('create', 'EntryTest')

  const addButton = canCreate && (
    <Button type="button" size="sm" variant={both ? 'outline' : 'default'} onClick={() => setCreating(true)} disabled={!q.data?.sessions?.length}>
      <Plus className="mr-1 size-3.5" />{both ? 'New test here' : 'New entry test'}
    </Button>
  )

  return (
    <section className={cn('space-y-3', both && 'rounded-2xl border border-border p-3')}>
      {(both || addButton) && (
        <div className="flex items-center justify-between gap-2">
          {both ? <h2 className="text-base font-semibold">{campusName}{q.data ? <span className="ml-2 text-xs font-normal text-muted-foreground">{q.data.tests.length} test(s)</span> : null}</h2> : <span />}
          {addButton}
        </div>
      )}
      {q.loading && <Skeleton className="h-32 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !q.data.sessions.length && <Alert><AlertDescription>Add an upcoming (or active) academic session first: applicants are admitted into its classes.</AlertDescription></Alert>}
      {q.data && !q.data.tests.length && (
        <div className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">No entry tests{both ? ' at this campus' : ''} yet.</div>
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
        <TestDialog target={{}} campusId={campusId} campusName={both ? campusName : null} sessions={q.data?.sessions ?? []} onClose={() => setCreating(false)}
          onSaved={(t) => { q.reload(); if (t?.id) navigate(`/portal/entry-tests/${t.id}${campusQuery}`) }} />
      )}
    </section>
  )
}
