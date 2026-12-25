import { useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { CalendarClock, Plus, ShieldAlert, ShieldCheck, User, Users } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '../hooks/useFeeQuery'
import {
  listConcessionsService, createConcessionService, updateConcessionService, concessionSiblingsService, concessionRoomService,
} from '../services/feeOffice.service'
import { listFeeHeadsService } from '../services/feeHeads.service'
import {
  CONCESSION_KINDS, CONCESSION_STATE, TEMP_KINDS, concessionText, kindLabel, monthRangeText, monthText, rupees,
} from '../utils/feeFormat'
import StudentSearch from '../components/StudentSearch'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'

// Fees → Concessions, two types (URL ?type=permanent|temporary):
//   Permanent = any kind (sibling, staff child, merit…); stays from session to session until switched
//     off. The SIBLING kind only for a student whose brother / sister (same father CNIC AND the same
//     father name, either campus) studies this session. Older ones that fail the check still apply,
//     marked "Not verified".
//   Temporary = THIS month only: an amount in rupees off the month's fee (at most what the month can
//     still take off, shown with the amount payable now), with a reason (medical, need…).
// Saving one changes the student's unpaid challan at once (paid ones stay); the message says how the
// payable amount changed. Switched off, never deleted.
const TYPES = [
  { value: 'permanent', label: 'Permanent', icon: Users },
  { value: 'temporary', label: 'Temporary', icon: CalendarClock },
]

// What a saved concession did to the challans already made: { changed, kept } from the server.
const showResult = (title, challans, inForce) => {
  const { changed = [], kept = [] } = challans ?? {}
  const lines = [
    ...changed.map((c) => `${c.period}: payable ${rupees(c.balanceBefore)} → ${rupees(c.balance)}`),
    ...kept.map((k) => `${k.period} (${k.challanNo}) not changed: ${k.reason}`),
  ]
  if (!lines.length && inForce) lines.push('No unpaid challan changed: it applies to the next challans.')
  const options = {
    description: lines.length ? <div className="space-y-0.5">{lines.map((l) => <p key={l}>{l}</p>)}</div> : undefined,
    duration: lines.length ? 10000 : undefined,
  }
  if (kept.length) toast.warning(title, options)
  else toast.success(title, options)
}

const nowMonth = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export default function FeeConcessionsPage() {
  const { campusId, sessionId } = useOutletContext()
  const ability = useAbility(AbilityContext)
  const canEdit = ability.can('create', 'FeeConcession')
  const [params, setParams] = useSearchParams()
  const type = params.get('type') === 'temporary' ? 'temporary' : 'permanent'
  const setType = (t) => setParams((p) => { const n = new URLSearchParams(p); n.set('type', t); return n }, { replace: true })
  const [showOff, setShowOff] = useState(false)
  const list = useFeeQuery(`${campusId}|${sessionId}|concessions`, () => listConcessionsService(campusId, { sessionId }))
  const heads = useFeeQuery(`${campusId}|heads`, () => listFeeHeadsService(campusId, { isActive: true, limit: 100 }))
  const [editing, setEditing] = useState(null) // { duration } = new, or a concession

  const all = list.data?.concessions ?? []
  const live = (c) => c.state === 'active' || c.state === 'upcoming'
  const ofType = all.filter((c) => c.duration === type)
  const rows = showOff ? ofType : ofType.filter(live)
  const count = (t) => all.filter((c) => c.duration === t && live(c)).length
  const unverified = all.filter((c) => c.duration === 'permanent' && c.isActive && c.check && !c.check.verified)

  const sort = useTableSort(rows, {
    name: (c) => c.student?.fullName, cls: (c) => `${c.class?.className ?? ''} ${c.class?.sectionName ?? ''}`,
    value: (c) => concessionText(c), note: (c) => c.note, by: (c) => c.approvedByName,
    kin: (c) => (c.check?.verified ? `0 ${c.check.siblings.length}` : `1 ${c.check?.reason ?? ''}`),
    kind: (c) => kindLabel(c.kind), months: (c) => c.fromMonth, state: (c) => CONCESSION_STATE[c.state]?.label,
  })

  const toggle = async (c) => {
    const result = await updateConcessionService(campusId, c.id, { isActive: !c.isActive })
    if (!result.success) { toast.error(result.message); return }
    showResult(c.isActive ? 'Concession switched off' : 'Concession switched on', result.data?.challans, !c.isActive)
    list.reload()
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl border border-border bg-card p-1">
          {TYPES.map((t) => (
            <button key={t.value} type="button" onClick={() => setType(t.value)}
              className={cn('flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm', type === t.value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}>
              <t.icon className="size-3.5" />{t.label}
              <span className={cn('rounded-full px-1.5 text-[11px]', type === t.value ? 'bg-primary-foreground/20' : 'bg-muted')}>{count(t.value)}</span>
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={showOff} onCheckedChange={setShowOff} /> {type === 'temporary' ? 'Show ended / switched off' : 'Show switched off'}
        </label>
        {canEdit && (
          <Button type="button" size="sm" className="ml-auto" onClick={() => setEditing({ duration: type })}>
            <Plus className="mr-1.5 size-3.5" />Add concession
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {type === 'permanent'
          ? 'Stays from session to session until switched off (sibling, staff child, merit…). A sibling concession only when a brother / sister with the same father CNIC and the same father name studies this session (either campus).'
          : 'This month only: an amount off the payable fee, with a reason (medical leave, need…).'}
        {' '}The payable amount of the student’s unpaid challan changes at once; paid challans stay as they are.
      </p>

      {type === 'permanent' && unverified.length > 0 && (
        <Alert className="border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40">
          <ShieldAlert className="size-4 text-amber-700" />
          <AlertDescription className="text-amber-900 dark:text-amber-200">
            {unverified.length} sibling concession(s) are <b>not verified</b> (father CNIC / father name). They still apply:
            correct the student records and they turn verified by themselves.
          </AlertDescription>
        </Alert>
      )}

      {list.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {list.error && <Alert variant="destructive"><AlertDescription>{list.error}</AlertDescription></Alert>}
      {list.data && rows.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
          No {type} concessions{showOff ? '' : ' in force'}.
        </div>
      )}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <SortHead sort={sort} k="name" className="px-3 py-2 font-medium">Student</SortHead>
                <SortHead sort={sort} k="cls" className="px-3 py-2 font-medium">Class</SortHead>
                <SortHead sort={sort} k="kind" className="px-3 py-2 font-medium">{type === 'temporary' ? 'Reason' : 'Kind'}</SortHead>
                {type === 'temporary' && <SortHead sort={sort} k="months" className="px-3 py-2 font-medium">Months</SortHead>}
                <SortHead sort={sort} k="value" className="px-3 py-2 font-medium">Concession</SortHead>
                {type === 'permanent' && <SortHead sort={sort} k="kin" className="px-3 py-2 font-medium">Brothers / sisters</SortHead>}
                {type === 'permanent' && <SortHead sort={sort} k="note" className="px-3 py-2 font-medium">Note</SortHead>}
                <SortHead sort={sort} k="by" className="px-3 py-2 font-medium">Approved by</SortHead>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sort.rows.map((c) => (
                <tr key={c.id} className={cn(!live(c) && 'text-muted-foreground')}>
                  <td className="px-3 py-2">
                    <p className="font-medium">{c.student?.fullName}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">{c.student?.grNo}</p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {c.class ? <RichText text={classLabelText(c.class.className, c.class.sectionName)} ordinal /> : <span className="text-xs">not here this session</span>}
                  </td>
                  <td className="px-3 py-2">
                    <p>{kindLabel(c.kind)}</p>
                    {type === 'temporary' && <p className="text-xs text-muted-foreground">{c.note}</p>}
                  </td>
                  {type === 'temporary' && (
                    <td className="whitespace-nowrap px-3 py-2">
                      <p>{monthRangeText(c.fromMonth, c.toMonth)}</p>
                      <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', CONCESSION_STATE[c.state]?.className)}>{CONCESSION_STATE[c.state]?.label}</span>
                    </td>
                  )}
                  <td className="px-3 py-2 font-medium">{concessionText(c)}{!c.isActive && ' (off)'}</td>
                  {type === 'permanent' && <td className="px-3 py-2"><SiblingCell check={c.check} /></td>}
                  {type === 'permanent' && <td className="px-3 py-2 text-xs">{c.note}</td>}
                  <td className="px-3 py-2 text-xs">{c.approvedByName}</td>
                  <td className="px-3 py-2 text-right">
                    {canEdit && (
                      <div className="flex justify-end gap-1">
                        <Button type="button" size="xs" variant="ghost" onClick={() => setEditing(c)}>Edit</Button>
                        <Button type="button" size="xs" variant="outline" onClick={() => toggle(c)}>{c.isActive ? 'Switch off' : 'Switch on'}</Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConcessionDialog
        target={editing}
        onClose={() => setEditing(null)}
        campusId={campusId}
        sessionId={sessionId}
        heads={heads.data?.data ?? []}
        onSaved={(duration) => { list.reload(); if (duration) setType(duration) }}
      />
    </div>
  )
}

function SiblingLine({ s }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-lg border border-border px-1.5 py-0.5 text-xs">
      <b>{s.fullName}</b> · <RichText text={classLabelText(s.className, s.sectionName)} ordinal />
      <span className="text-muted-foreground">· {s.campusName}</span>
    </span>
  )
}

// Brothers / sisters of a permanent (sibling) concession: verified with the list, or why not.
function SiblingCell({ check }) {
  if (!check) return null
  if (!check.verified) {
    return (
      <p className="flex items-start gap-1 text-xs text-red-700 dark:text-red-400">
        <ShieldAlert className="mt-0.5 size-3.5 shrink-0" /><span><b>Not verified:</b> {check.message}</span>
      </p>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-1">
      <ShieldCheck className="size-3.5 text-emerald-600" />
      {check.siblings.map((s) => <SiblingLine key={s.enrollmentId} s={s} />)}
    </div>
  )
}

// The picked student's family as a tree, PARENT based only (user, Dec 2026: never guardian / phone):
// the father (name · CNIC) on top, then this student and the brothers / sisters with the same father
// CNIC and the same father name (either campus). For the Sibling kind it ends with the verdict that
// decides whether Save may go.
function FamilyTree({ student, sib, sibling }) {
  const check = sib.data?.check
  if (sib.loading) return <Skeleton className="h-20 w-full rounded-lg" />
  if (!check) return sib.error ? <p className="text-xs text-destructive">{sib.error}</p> : null
  const kids = check.siblings ?? []
  const tone = !sibling ? 'border-border bg-muted/30'
    : check?.verified ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40'
      : 'border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/40'
  return (
    <div className={cn('space-y-2 rounded-lg border px-3 py-2 text-xs', tone)}>
      <p className="flex items-center gap-1.5">
        <Users className="size-3.5 text-muted-foreground" />
        Father: <b>{check?.fatherName || '—'}</b>
        <span className="text-muted-foreground">· CNIC</span> <b className="font-mono">{check?.cnic || '—'}</b>
      </p>
      <ul className="ml-1.5 space-y-1 border-l border-border pl-3">
        <li className="relative before:absolute before:-left-3 before:top-2 before:h-px before:w-2.5 before:bg-border">
          <span className="inline-flex flex-wrap items-center gap-1">
            <User className="size-3.5 text-primary" />
            <b>{student.student?.fullName}</b>
            {student.class && <>· <RichText text={classLabelText(student.class.className, student.class.sectionName)} ordinal /></>}
            <span className="rounded bg-primary/10 px-1 text-[10px] font-medium text-primary">this student</span>
          </span>
        </li>
        {kids.map((k) => (
          <li key={k.enrollmentId} className="relative before:absolute before:-left-3 before:top-2 before:h-px before:w-2.5 before:bg-border">
            <span className="inline-flex flex-wrap items-center gap-1">
              <User className="size-3.5 text-muted-foreground" />
              <b>{k.fullName}</b> · <RichText text={classLabelText(k.className, k.sectionName)} ordinal />
              {k.grNo && <span className="font-mono text-muted-foreground">· GR {k.grNo}</span>}
              <span className="text-muted-foreground">· {k.campusName}</span>
            </span>
          </li>
        ))}
        {kids.length === 0 && <li className="text-muted-foreground">No brother / sister with the same father CNIC and father name this session.</li>}
      </ul>
      {sibling && check && (check.verified ? (
        <p className="flex items-center gap-1 font-medium text-emerald-800 dark:text-emerald-300">
          <ShieldCheck className="size-3.5" />Sibling concession allowed: same father CNIC and father name.
        </p>
      ) : (
        <p className="flex items-start gap-1 font-medium text-red-800 dark:text-red-300">
          <ShieldAlert className="mt-0.5 size-3.5 shrink-0" /><span>No sibling concession: {check.message}</span>
        </p>
      ))}
    </div>
  )
}
// Temporary concession: the month it is for (this month), what the student owes now and the most
// that can be taken off this month's challan.
function TempMonthBox({ room, target }) {
  if (room.loading) return <Skeleton className="h-14 w-full rounded-lg" />
  if (room.error) return <p className="text-xs text-destructive">{room.error}</p>
  const r = room.data
  if (!r) return null
  const month = target?.id && target.fromMonth ? monthRangeText(target.fromMonth, target.toMonth) : monthText(r.month)
  return (
    <div className="grid gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs sm:grid-cols-3">
      <p><span className="block text-muted-foreground">Month</span><b className="text-sm">{month}</b></p>
      <p><span className="block text-muted-foreground">Payable now</span><b className="text-sm">{rupees(r.payableNow)}</b></p>
      <p>
        <span className="block text-muted-foreground">Most concession</span>
        {r.maxOff !== null
          ? <b className="text-sm text-emerald-700 dark:text-emerald-400">{rupees(r.maxOff)}</b>
          : <span className="text-muted-foreground">{monthText(r.month)} challan not made yet</span>}
      </p>
    </div>
  )
}
function ConcessionDialog({ target, onClose, campusId, sessionId, heads, onSaved }) {
  const isNew = target && !target.id
  const [form, setForm] = useState(null)
  const [formFor, setFormFor] = useState(null)
  const key = target ? (target.id ?? 'new') : null
  if (key !== null && formFor !== key) {
    setFormFor(key)
    setForm({
      duration: target.id ? target.duration : null, // a new one asks the type first
      student: target.id ? { enrollmentId: target.enrollmentId, student: target.student } : null,
      kind: target.kind ?? null, // set when the type is chosen
      fromMonth: target.fromMonth ?? nowMonth(),
      toMonth: target.toMonth ?? nowMonth(),
      mode: target.mode ?? 'percent',
      value: target.value != null ? String(target.value) : '',
      feeHeadId: target.feeHeadId ? String(target.feeHeadId) : 'all',
      note: target.note ?? '',
    })
  }
  if (key === null && formFor !== null) setFormFor(null)
  const [saving, setSaving] = useState(false)
  // the picked student's family tree (every kind); for a new Sibling concession the check decides Save
  const sibEnrollment = target && form?.duration ? form.student?.enrollmentId ?? null : null
  const sib = useFeeQuery(sibEnrollment ? `${campusId}|${sessionId}|conc-sib|${sibEnrollment}` : null,
    () => concessionSiblingsService(campusId, sibEnrollment, { sessionId }))
  // temporary: this month, what the student owes now and the most that can be taken off
  const roomFor = form?.duration === 'temporary' ? sibEnrollment : null
  const room = useFeeQuery(roomFor ? `${campusId}|${sessionId}|conc-room|${roomFor}|${target?.id ?? ''}` : null,
    () => concessionRoomService(campusId, roomFor, { sessionId, ...(target?.id ? { concessionId: target.id } : {}) }))
  if (!target || !form) return null

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  // a new one: Sibling = the tuition fee, any other kind = all monthly fees (can be changed)
  const tuition = heads.find((h) => /tuition/i.test(h.name))
  const headFor = (kind) => (kind === 'sibling' && tuition ? String(tuition.id) : 'all')
  const pickType = (duration, kind) => set({ duration, kind, feeHeadId: headFor(kind), ...(duration === 'temporary' ? { mode: 'fixed' } : {}) })
  const temp = form.duration === 'temporary'
  const sibling = !temp && form.kind === 'sibling'
  const maxOff = temp ? room.data?.maxOff ?? null : null
  const value = Number(form.value)
  const invalid = !form.student || !(value > 0) || (form.mode === 'percent' && value > 100)
    || (temp && (room.loading || (maxOff !== null && value > maxOff)))
    || (isNew && sibling && !sib.data?.check?.verified)

  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    setSaving(true)
    // temporary: an amount on this month's fees (the server sets the month)
    const body = temp
      ? { mode: 'fixed', value, kind: form.kind, feeHeadId: null }
      : { mode: form.mode, value, kind: form.kind, feeHeadId: form.feeHeadId === 'all' ? null : Number(form.feeHeadId), note: form.note.trim() || null }
    const result = isNew
      ? await createConcessionService(campusId, {
        ...body, duration: form.duration, sessionId, enrollmentId: form.student.enrollmentId,
      })
      : await updateConcessionService(campusId, target.id, body)
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    showResult('Concession saved', result.data?.challans, isNew || target.isActive)
    onClose()
    onSaved?.(form.duration)
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {!form.duration ? (
          <div className="space-y-4">
            <DialogHeader>
              <DialogTitle>Add concession</DialogTitle>
              <DialogDescription>Which type of concession?</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2">
              <button type="button" onClick={() => pickType('permanent', 'sibling')}
                className="space-y-1 rounded-xl border border-border p-4 text-left hover:border-primary hover:bg-muted/50">
                <Users className="size-5 text-primary" />
                <p className="font-semibold">Permanent</p>
                <p className="text-xs text-muted-foreground">Sibling, staff child, merit… Stays every session until switched off. Sibling: same father CNIC and father name.</p>
              </button>
              <button type="button" onClick={() => pickType('temporary', 'medical')}
                className="space-y-1 rounded-xl border border-border p-4 text-left hover:border-primary hover:bg-muted/50">
                <CalendarClock className="size-5 text-primary" />
                <p className="font-semibold">Temporary</p>
                <p className="text-xs text-muted-foreground">This month only: an amount off the payable fee, with a reason (medical leave, need…).</p>
              </button>
            </div>
            <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button></DialogFooter>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{isNew ? 'Add' : 'Edit'} {temp ? 'temporary' : 'permanent'} concession</DialogTitle>
              <DialogDescription>Changes the unpaid challan at once and applies to the next ones. A paid challan is not changed.</DialogDescription>
            </DialogHeader>

            <div className="space-y-1.5">
              <Label>Student</Label>
              {form.student ? (
                <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm">
                  <span><b>{form.student.student?.fullName}</b> <span className="font-mono text-xs text-muted-foreground">{form.student.student?.grNo}</span></span>
                  {isNew && <Button type="button" size="xs" variant="ghost" onClick={() => set({ student: null })}>Change</Button>}
                </div>
              ) : (
                <StudentSearch campusId={campusId} sessionId={sessionId} onPick={(s) => set({ student: s })} compact autoFocus />
              )}
              {form.student && <FamilyTree student={form.student} sib={sib} sibling={sibling} />}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {!temp && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Kind</Label>
                  <Select value={form.kind} onValueChange={(v) => set({ kind: v, ...(isNew ? { feeHeadId: headFor(v) } : {}) })}>
                    <SelectTrigger className="w-full"><SelectValue>{(v) => kindLabel(v)}</SelectValue></SelectTrigger>
                    <SelectContent>{CONCESSION_KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              )}
              {temp && (
                <>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>Reason</Label>
                    <Select value={form.kind} onValueChange={(v) => set({ kind: v })}>
                      <SelectTrigger className="w-full"><SelectValue>{(v) => kindLabel(v)}</SelectValue></SelectTrigger>
                      <SelectContent>{TEMP_KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="sm:col-span-2"><TempMonthBox room={room} target={target} /></div>
                </>
              )}
              {!temp && (
                <>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>On</Label>
                <Select value={form.feeHeadId} onValueChange={(v) => set({ feeHeadId: v })}>
                  <SelectTrigger className="w-full">
                    <SelectValue>{(v) => (v === 'all' ? 'All monthly fees' : heads.find((h) => String(h.id) === v)?.name ?? 'Fee head')}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All monthly fees (tuition etc.)</SelectItem>
                    {heads.map((h) => <SelectItem key={h.id} value={String(h.id)}>{h.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Type</Label>
                <Select value={form.mode} onValueChange={(v) => set({ mode: v })}>
                  <SelectTrigger className="w-full"><SelectValue>{(v) => (v === 'percent' ? 'Percentage (%)' : 'Fixed amount (Rs)')}</SelectValue></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percent">Percentage (%)</SelectItem>
                    <SelectItem value="fixed">Fixed amount (Rs)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
                </>
              )}
              {temp ? (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="conc-value">Concession amount (Rs)</Label>
                  <Input id="conc-value" type="number" min="1" max={maxOff ?? undefined} step="any"
                    value={form.value} onChange={(e) => set({ value: e.target.value })} />
                  {maxOff !== null && value > maxOff && <p className="text-xs text-destructive">At most {rupees(maxOff)}.</p>}
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="conc-value">{form.mode === 'percent' ? 'Percent off' : 'Rupees off each month'}</Label>
                    <Input id="conc-value" type="number" min="1" max={form.mode === 'percent' ? 100 : undefined} step="any"
                      value={form.value} onChange={(e) => set({ value: e.target.value })} />
                    {form.mode === 'percent' && value > 100 && <p className="text-xs text-destructive">At most 100%.</p>}
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="conc-note">Note (optional)</Label>
                    <Input id="conc-note" value={form.note} maxLength={255} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. brother in 7th EAGLE" />
                  </div>
                </>
              )}
            </div>

            <DialogFooter>
              {isNew && <Button type="button" variant="ghost" className="mr-auto" onClick={() => set({ duration: null })} disabled={saving}>Back</Button>}
              <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
              <Button type="submit" disabled={saving || invalid}>{saving ? 'Saving…' : 'Save'}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

