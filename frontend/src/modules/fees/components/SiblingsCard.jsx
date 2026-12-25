import { useState } from 'react'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { Users } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { Button } from '@/components/ui/button'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { siblingsService, setFamilyService, familyChallanService } from '../services/feeOffice.service'
import StudentSearch from './StudentSearch'

// Collect fee: the student's brothers / sisters on BOTH campuses, matched BY FATHER (same father
// CNIC + father name) or BY GUARDIAN (guardian account or the same guardian phone): the office
// picks the basis (remembered per browser). "Make family challan" puts the unpaid challans of this
// student and the ones listed on one family number (paid together). The office (Campus Admin /
// Super Admin) can also join a child to another family by hand, keep a child separate, or go back
// to the automatic match. A brother / sister of the other campus is tagged with the campus.
const BASIS_KEY = 'fees.familyBasis'
const BASES = [{ value: 'father', label: 'By father' }, { value: 'guardian', label: 'By guardian' }]
export default function SiblingsCard({ campusId, sessionId, enrollmentId, onOpen, onFamilyChanged }) {
  const ability = useAbility(AbilityContext)
  const canChange = ability.can('cancel', 'FeeChallan')
  const canFamily = ability.can('create', 'FeeChallan')
  const [basis, setBasisState] = useState(() => {
    try { return localStorage.getItem(BASIS_KEY) === 'guardian' ? 'guardian' : 'father' } catch { return 'father' }
  })
  const setBasis = (v) => { setBasisState(v); try { localStorage.setItem(BASIS_KEY, v) } catch { /* private mode */ } }
  const q = useFeeQuery(`${campusId}|${sessionId}|siblings|${enrollmentId}|${basis}`, () => siblingsService(campusId, enrollmentId, { sessionId, basis }))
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
  const makeFamily = async () => {
    setBusy(true)
    const r = await familyChallanService(campusId, enrollmentId, { sessionId, basis })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(`Family challan ${r.data.familyNo}: ${r.data.children} children pay together`)
    onFamilyChanged?.()
  }

  return (
    <div className="space-y-2 rounded-2xl border border-border bg-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <Users className="size-4 text-muted-foreground" />
        <p className="text-sm font-semibold">Brothers / sisters</p>
        <span className="text-xs text-muted-foreground">
          {data.familyCode === '-' ? 'kept separate by the office' : manual ? 'set by the office'
            : basis === 'father' ? 'same father CNIC and father name' : 'same guardian (account or phone)'}
        </span>
        <div className="flex rounded-lg border border-border p-0.5" role="group" aria-label="Find brothers / sisters">
          {BASES.map((b) => (
            <button key={b.value} type="button" aria-pressed={basis === b.value} onClick={() => setBasis(b.value)}
              className={`rounded-md px-2 py-0.5 text-xs font-medium ${basis === b.value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>
              {b.label}
            </button>
          ))}
        </div>
        {canChange && (
          <div className="ml-auto flex flex-wrap gap-1">
            <Button type="button" size="xs" variant="outline" disabled={busy} onClick={() => setJoining((v) => !v)}>Join a family…</Button>
            {data.familyCode !== '-' && <Button type="button" size="xs" variant="ghost" disabled={busy} onClick={() => change({ mode: 'separate' }, 'This student is kept separate')}>Keep separate</Button>}
            {data.familyCode && <Button type="button" size="xs" variant="ghost" disabled={busy} onClick={() => change({ mode: 'auto' }, 'Back to the automatic match')}>Automatic</Button>}
          </div>
        )}
      </div>
      {basis === 'father' && !manual && data.familyCode !== '-' && (
        <p className="text-xs text-muted-foreground">Father: <b className="text-foreground">{data.fatherName || '—'}</b> · CNIC <b className="font-mono text-foreground">{data.fatherCnic || 'not entered'}</b></p>
      )}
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
      {canFamily && data.siblings.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2">
          <Button type="button" size="xs" disabled={busy} onClick={makeFamily}>Make family challan ({data.siblings.length + 1} children)</Button>
          <span className="text-[11px] text-muted-foreground">Their unpaid challans get one family number and are paid together.</span>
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
