import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import RecordsList from '../components/RecordsList'
import { myRecordsService } from '../services/discipline.service'

// Student portal → Discipline → My disciplinary record: the records the Chief Proctor put on the
// student's profile (every campus), read only.
export default function MyRecordsPage() {
  const q = useFeeQuery('discipline-mine', () => myRecordsService())
  return (
    <div className="space-y-3">
      {q.loading && <Skeleton className="h-32 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && (
        <>
          <p className="text-sm text-muted-foreground">{q.data.length ? `${q.data.length} disciplinary record(s) on your profile.` : ' '}</p>
          <RecordsList records={q.data} empty="Nothing on your record. Well done!" />
        </>
      )}
    </div>
  )
}
