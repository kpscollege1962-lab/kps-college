import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { toast } from 'sonner'
import { Pencil } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import PersonPhoto from '@/components/photo/PersonPhoto'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { listEnrollmentsService } from '@/modules/enrollments/services/enrollments.service'
import StudentForm from '@/modules/students/components/StudentForm'
import { useMyFormMasterClasses } from '../hooks/useMyFormMasterClasses'
import { listFormClassStudentsService, updateFormClassStudentService } from '../services/myClasses.service'

// Students tab of a class. The class in-charge (form master = own Period 1 teacher; a rota cover
// does not count) sees every student's contact details and may change them: phone numbers,
// B-Form, father's CNIC / occupation, emails, address... Name, father name and date of birth stay
// with the school office (the server refuses them too).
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

  if (error) return <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
  if (!rows) return <ListSkeleton />
  if (rows.length === 0) return <Empty />

  const q = search.trim().toLowerCase()
  const shown = q
    ? rows.filter(({ student: s }) => [s.full_name, s.gr_no, s.father_name, primaryPhone(s)].some((v) => String(v ?? '').toLowerCase().includes(q)))
    : rows

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-sm text-muted-foreground">
          You are this class&apos;s in-charge: you can update students&apos; phone numbers, B-Form, father&apos;s CNIC, emails and address.
          Name, father name and date of birth are changed by the school office.
        </p>
        <Input className="h-8 w-56" placeholder="Search name, GR No, phone" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="bg-card border border-border rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="px-3 py-2.5 font-medium">Class No</th>
              <th className="px-3 py-2.5 font-medium">Student</th>
              <th className="px-3 py-2.5 font-medium">GR No</th>
              <th className="px-3 py-2.5 font-medium">Father</th>
              <th className="px-3 py-2.5 font-medium">Phone</th>
              <th className="px-3 py-2.5 font-medium">Father CNIC</th>
              <th className="px-3 py-2.5 font-medium">Email</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {shown.map(({ enrollmentId, classNo, student: s }) => (
              <tr key={enrollmentId}>
                <td className="px-3 py-2">
                  <span className="font-mono text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded">{classNo}</span>
                </td>
                <td className="px-3 py-2">
                  <span className="flex items-center gap-2 font-medium text-foreground">
                    <PersonPhoto url={s.photo_url} name={s.full_name} className="size-8 text-[10px]" rounded="rounded-full" />
                    {s.full_name}
                  </span>
                </td>
                <td className="px-3 py-2 font-mono">{s.gr_no}</td>
                <td className="px-3 py-2">{s.father_name}</td>
                <td className="px-3 py-2 font-mono">{primaryPhone(s) ?? <Missing />}</td>
                <td className="px-3 py-2 font-mono">{s.father_cnic ?? <Missing />}</td>
                <td className="px-3 py-2">{s.email || s.father_email || <Missing />}</td>
                <td className="px-3 py-2 text-right">
                  <Button type="button" size="sm" variant="outline" onClick={() => openEdit(s)}>
                    <Pencil className="mr-1 size-3.5" />Edit details
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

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

  if (loading) return <ListSkeleton />
  if (error) return <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
  if (students.length === 0) return <Empty />

  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th className="px-4 py-2.5 font-medium">Class No</th>
            <th className="px-4 py-2.5 font-medium">Student</th>
            <th className="px-4 py-2.5 font-medium">GR No</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {students.map((enr) => (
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
