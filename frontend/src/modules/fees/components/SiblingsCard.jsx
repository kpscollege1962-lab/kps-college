import { useState } from 'react'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { Users } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { Button } from '@/components/ui/button'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { siblingsService, setFamilyService } from '../services/feeOffice.service'
import StudentSearch from './StudentSearch'

// Collect fee: the student's brothers / sisters (same guardian, parent phone or father CNIC) on
// BOTH campuses, used for family challans. The office (Campus Admin / Super Admin) can join a
// child to another family (any campus), keep a child separate, or go back to the automatic match.
// A brother / sister of the other campus is tagged with the campus (opened at that campus).
export default function SiblingsCard({ campusId, sessionId, enrollmentId, onOpen }) {
  const ability = useAbility(AbilityContext)
  const canChange = ability.can('cancel', 'FeeChallan')
  const q = useFeeQuery(`${campusId}|${sessionId}|siblings|${enrollmentId}`, () => siblingsService(campusId, enrollmentId, { sessionId }))
  const [joining, setJoining] = useState(false)
  const [busy, setBusy] = useState(false)
  const data = q.data
  if (!data) return null

  const change = async (body, msg) => {
    setBusy(true)
    const r = await setFamilyService(campusId, enrollmentId, body)
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(msg)
    setJoining(false)
    q.reload()
  }
  const manual = data.familyCode && data.familyCode !== '-'

  return (
    <div className="space-y-2 rounded-2xl border border-border bg-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <Users className="size-4 text-muted-foreground" />
        <p className="text-sm font-semibold">Brothers / sisters</p>
        <span className="text-xs text-muted-foreground">
          {data.familyCode === '-' ? 'kept separate by the office' : manual ? 'set by the office' : 'found by guardian / phone / CNIC'}
        </span>
        {canChange && (
          <div className="ml-auto flex flex-wrap gap-1">
            <Button type="button" size="xs" variant="outline" disabled={busy} onClick={() => setJoining((v) => !v)}>Join a family…</Button>
            {data.familyCode !== '-' && <Button type="button" size="xs" variant="ghost" disabled={busy} onClick={() => change({ mode: 'separate' }, 'This student is kept separate')}>Keep separate</Button>}
            {data.familyCode && <Button type="button" size="xs" variant="ghost" disabled={busy} onClick={() => change({ mode: 'auto' }, 'Back to the automatic match')}>Automatic</Button>}
          </div>
        )}
      </div>
      {data.siblings.length === 0
        ? <p className="text-xs text-muted-foreground">No brother / sister found in this session.</p>
        : (
          <div className="flex flex-wrap gap-1.5">
            {data.siblings.map((s) => (s.otherCampus ? (
              <span key={s.enrollmentId} className="rounded-lg border border-sky-300 bg-sky-50 px-2 py-1 text-xs dark:border-sky-800 dark:bg-sky-950/40"
                title="At the other campus: on the same family challan, paid at either counter">
                <b>{s.fullName}</b> · <RichText text={classLabelText(s.className, s.sectionName)} ordinal /> · GR {s.grNo}
                <span className="ml-1 font-medium text-sky-800 dark:text-sky-300">· {s.campusName}</span>
              </span>
            ) : (
              <button key={s.enrollmentId} type="button" onClick={() => onOpen?.(s.enrollmentId)}
                className="rounded-lg border border-border px-2 py-1 text-left text-xs hover:bg-muted">
                <b>{s.fullName}</b> · <RichText text={classLabelText(s.className, s.sectionName)} ordinal /> · GR {s.grNo}
              </button>
            )))}
          </div>
        )}
      {joining && (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Find the brother / sister to join this student with (either campus):</p>
          <StudentSearch campusId={campusId} sessionId={sessionId} compact autoFocus allCampuses
            onPick={(s) => (s.enrollmentId === enrollmentId ? toast.error('Choose another student') : change({ mode: 'join', withEnrollmentId: s.enrollmentId }, 'Joined as one family'))} />
        </div>
      )}
    </div>
  )
}
