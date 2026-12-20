import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { toast } from 'sonner'
import { Camera, Pencil } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import PersonPhoto from '@/components/photo/PersonPhoto'
import PhotoUploadDialog from '@/components/photo/PhotoUploadDialog'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { listEnrollmentsService } from '@/modules/enrollments/services/enrollments.service'
import StudentForm from '@/modules/students/components/StudentForm'
import { useMyFormMasterClasses } from '../hooks/useMyFormMasterClasses'
import {
  listFormClassStudentsService, updateFormClassStudentService, saveFormClassPhotoService, removeFormClassPhotoService,
} from '../services/myClasses.service'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'

// Students tab of a class. The class in-charge (form master = own Period 1 teacher; a rota cover
// does not count) sees every student's contact details and may change them: phone numbers,
// B-Form, father's CNIC / occupation, emails, address... and takes / uploads their passport photos
// (click the photo). Name, father name and date of birth stay with the school office (the server
// refuses them too).
export default function MyClassStudentsPage() {
  const { classGroupId, sectionId } = useParams()
  const { activeRole } = useRoleContext()
  const campusId = activeRole?.campusId
  const { classes: formMasterOf, loaded } = useMyFormMasterClasses(campusId)
  const inCharge = formMasterOf.some(
    (c) => !c.viaRota && String(c.classGroupId) === classGroupId && String(c.sectionId) === sectionId,
  )

  if (!loaded) return <ListSkeleton />
  return inCharge
    ? <InChargeStudents campusId={campusId} classGroupId={Number(classGroupId)} sectionId={Number(sectionId)} />
    : <PlainStudents campusId={campusId} classGroupId={Number(classGroupId)} sectionId={Number(sectionId)} />
}

function ListSkeleton() {
  return (
    <div className="space-y-2">
      {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-xl" />)}
    </div>
  )
}

function Empty() {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-20 border border-dashed border-border rounded-2xl">
      <p className="text-sm font-medium text-foreground">No students enrolled in this class yet</p>
    </div>
  )
}

const primaryPhone = (s) => (s.contacts?.find((c) => c.is_primary === 1) ?? s.contacts?.[0])?.phone ?? null

function InChargeStudents({ campusId, classGroupId, sectionId }) {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [photoOf, setPhotoOf] = useState(null)
  const [missingOnly, setMissingOnly] = useState(false)
  const [chain, setChain] = useState(false)
  const nextRef = useRef(null)

  useEffect(() => {
    if (!campusId) return
    let alive = true
    listFormClassStudentsService({ campusId, classGroupId, sectionId }).then((r) => {
      if (!alive) return
      if (r.success) { setRows(r.data.students); setError(null) } else setError(r.message)
    })
    return () => { alive = false }
  }, [campusId, classGroupId, sectionId])

  const openEdit = (student) => { setSaveError(null); setFieldErrors({}); setEditing(student) }

  const save = async (payload) => {
    setSaving(true)
    setSaveError(null)
    setFieldErrors({})
    const r = await updateFormClassStudentService(editing.id, { ...payload, campusId })
    setSaving(false)
    if (!r.success) {
      setFieldErrors(r.data?.errors?.fieldErrors ?? r.data?.fieldErrors ?? {})
      setSaveError(r.message)
      return
    }
    toast.success('Details saved')
    setRows((list) => list.map((x) => (x.student.id === r.data.id ? { ...x, student: r.data } : x)))
    setEditing(null)
  }

  const q = search.trim().toLowerCase()
  const matched = (rows ?? []).filter(({ student: s }) => (!missingOnly || !s.photo_url)
    && (!q || [s.full_name, s.gr_no, s.father_name, primaryPhone(s)].some((v) => String(v ?? '').toLowerCase().includes(q))))
  const sort = useTableSort(matched, {
    no: (x) => x.classNo, name: (x) => x.student.full_name, gr: (x) => x.student.gr_no, father: (x) => x.student.father_name,
    phone: (x) => primaryPhone(x.student), cnic: (x) => x.student.father_cnic, email: (x) => x.student.email || x.student.father_email,
  })
  const shown = sort.rows // "One after another" follows the order on screen
  const withPhoto = (rows ?? []).filter((x) => x.student.photo_url).length

  const setPhotoUrl = (id, url) =>
    setRows((list) => list.map((x) => (x.student.id === id ? { ...x, student: { ...x.student, photo_url: url } } : x)))
  // "One after another": after a save, the next student in the list without a photo opens
  const savePhoto = async (file) => {
    const person = photoOf.student
    const r = await saveFormClassPhotoService(person.id, campusId, file)
    if (r.success) {
      setPhotoUrl(person.id, r.data.photoUrl)
      const at = shown.findIndex((x) => x.student.id === person.id)
      nextRef.current = chain
        ? [...shown.slice(at + 1), ...shown.slice(0, Math.max(at, 0))].find((x) => !x.student.photo_url && x.student.id !== person.id) ?? null
        : null
    }
    return r
  }
  const removePhoto = async () => {
    const r = await removeFormClassPhotoService(photoOf.student.id, campusId)
    if (r.success) { nextRef.current = null; setPhotoUrl(photoOf.student.id, null) }
    return r
  }
  const closeOrNext = (open) => {
    if (open) return
    setPhotoOf(nextRef.current)
    nextRef.current = null
  }

  if (error) return <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
  if (!rows) return <ListSkeleton />
  if (rows.length === 0) return <Empty />

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-sm text-muted-foreground">
          You are this class&apos;s in-charge: you can update students&apos; phone numbers, B-Form, father&apos;s CNIC, emails and address,
          and add their photos (Add photo). Name, father name and date of birth are changed by the school office.
        </p>
        <Input className="h-8 w-56" placeholder="Search name, GR No, phone" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <span>
          <b>{withPhoto}</b> of {rows.length} have a photo
          {rows.length > withPhoto && <span className="ml-2 text-amber-700 dark:text-amber-400">{rows.length - withPhoto} missing</span>}
        </span>
        <Label className="ml-auto flex cursor-pointer items-center gap-2 text-sm font-normal">
          <Switch checked={missingOnly} onCheckedChange={setMissingOnly} /> Without photo only
        </Label>
        <Label className="flex cursor-pointer items-center gap-2 text-sm font-normal" title="After saving a photo, open the next student without one">
          <Switch checked={chain} onCheckedChange={setChain} /> One after another
        </Label>
      </div>
      <div className="bg-card border border-border rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <SortHead sort={sort} k="no" className="px-3 py-2.5 font-medium">Class No</SortHead>
              <SortHead sort={sort} k="name" className="px-3 py-2.5 font-medium">Student</SortHead>
              <SortHead sort={sort} k="gr" className="px-3 py-2.5 font-medium">GR No</SortHead>
              <SortHead sort={sort} k="father" className="px-3 py-2.5 font-medium">Father</SortHead>
              <SortHead sort={sort} k="phone" className="px-3 py-2.5 font-medium">Phone</SortHead>
              <SortHead sort={sort} k="cnic" className="px-3 py-2.5 font-medium">Father CNIC</SortHead>
              <SortHead sort={sort} k="email" className="px-3 py-2.5 font-medium">Email</SortHead>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {shown.length === 0 && (
              <tr><td colSpan={8} className="px-3 py-8 text-center text-muted-foreground">{missingOnly && !q ? 'Every student has a photo.' : 'No student matches.'}</td></tr>
            )}
            {shown.map(({ enrollmentId, classNo, student: s }) => (
              <tr key={enrollmentId}>
                <td className="px-3 py-2">
                  <span className="font-mono text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded">{classNo}</span>
                </td>
                <td className="px-3 py-2">
                  <span className="flex items-center gap-2 font-medium text-foreground">
                    <button
                      type="button"
                      onClick={() => setPhotoOf({ student: s, classNo })}
                      title={s.photo_url ? 'Change photo' : 'Add photo'}
                      aria-label={`${s.photo_url ? 'Change' : 'Add'} photo of ${s.full_name}`}
                      className="group relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <PersonPhoto
                        url={s.photo_url}
                        name={s.full_name}
                        className={`size-9 text-[10px] ${s.photo_url ? '' : 'ring-2 ring-amber-400/70'}`}
                        rounded="rounded-full"
                      />
                      <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                        <Camera className="size-3.5" />
                      </span>
                      <span className="absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-card">
                        <Camera className="size-2.5" />
                      </span>
                    </button>
                    <span>
                      {s.full_name}
                      {!s.photo_url && (
                        <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 text-[10px] font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">No photo</span>
                      )}
                    </span>
                  </span>
                </td>
                <td className="px-3 py-2 font-mono">{s.gr_no}</td>
                <td className="px-3 py-2">{s.father_name}</td>
                <td className="px-3 py-2 font-mono">{primaryPhone(s) ?? <Missing />}</td>
                <td className="px-3 py-2 font-mono">{s.father_cnic ?? <Missing />}</td>
                <td className="px-3 py-2">{s.email || s.father_email || <Missing />}</td>
                <td className="px-3 py-2 text-right">
                  <span className="inline-flex gap-1.5">
                    <Button type="button" size="sm" variant={s.photo_url ? 'outline' : 'default'} onClick={() => setPhotoOf({ student: s, classNo })}>
                      <Camera className="mr-1 size-3.5" />{s.photo_url ? 'Change photo' : 'Add photo'}
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => openEdit(s)}>
                      <Pencil className="mr-1 size-3.5" />Edit details
                    </Button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <PhotoUploadDialog
        key={photoOf?.student.id ?? 'none'}
        open={Boolean(photoOf)}
        onOpenChange={closeOrNext}
        title={photoOf?.student.photo_url ? 'Change photo' : 'Add photo'}
        name={photoOf ? `${photoOf.student.full_name}${photoOf.classNo ? ` (No ${photoOf.classNo})` : ''}` : ''}
        currentUrl={photoOf?.student.photo_url}
        onSave={savePhoto}
        onRemove={removePhoto}
      />

      <Dialog open={Boolean(editing)} onOpenChange={(o) => { if (!o && !saving) setEditing(null) }}>
        <DialogContent className="sm:max-w-5xl overflow-y-auto max-h-[calc(100svh-4rem)]">
          <DialogHeader>
            <DialogTitle>Edit details: {editing?.full_name}</DialogTitle>
            <DialogDescription>Contact numbers, B-Form, father&apos;s CNIC, emails and address. Name, father name and date of birth: ask the school office.</DialogDescription>
          </DialogHeader>
          {editing && (
            <StudentForm
              key={editing.id}
              limited
              initialData={editing}
              onSubmit={save}
              onCancel={() => setEditing(null)}
              saving={saving}
              error={saveError}
              fieldErrors={fieldErrors}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

const Missing = () => <span className="text-xs text-muted-foreground">Not given</span>

function PlainStudents({ campusId, classGroupId, sectionId }) {
  const { activeSession } = useSessionContext()
  const sessionId = activeSession?.id
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!campusId || !sessionId) return
    setLoading(true)
    setError(null)
    listEnrollmentsService({ campusId, sessionId, classGroupId, sectionId, status: 'active', limit: 100 }).then((result) => {
      setLoading(false)
      if (result.success) setStudents(result.data.data)
      else setError(result.message)
    })
  }, [campusId, sessionId, classGroupId, sectionId])
  const sort = useTableSort(students, { no: (e) => e.class_no, name: (e) => e.student?.full_name, gr: (e) => e.student?.gr_no })

  if (loading) return <ListSkeleton />
  if (error) return <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
  if (students.length === 0) return <Empty />

  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <SortHead sort={sort} k="no" className="px-4 py-2.5 font-medium">Class No</SortHead>
            <SortHead sort={sort} k="name" className="px-4 py-2.5 font-medium">Student</SortHead>
            <SortHead sort={sort} k="gr" className="px-4 py-2.5 font-medium">GR No</SortHead>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {sort.rows.map((enr) => (
            <tr key={enr.id}>
              <td className="px-4 py-3">
                <span className="font-mono text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded">{enr.class_no}</span>
              </td>
              <td className="px-4 py-3 font-medium text-foreground">{enr.student?.full_name ?? '—'}</td>
              <td className="px-4 py-3 font-mono">{enr.student?.gr_no ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
