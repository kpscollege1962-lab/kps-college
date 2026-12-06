import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDate } from '@/lib/dateUtils'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { Field } from '@/modules/staff/components/StaffField'
import StaffPersonalCard from '@/modules/staff/components/StaffPersonalCard'
import StaffContactsCard from '@/modules/staff/components/StaffContactsCard'
import StaffQualificationsCard from '@/modules/staff/components/StaffQualificationsCard'
import StudentPersonalCard from '@/modules/students/components/StudentPersonalCard'
import StudentAdmissionCard from '@/modules/students/components/StudentAdmissionCard'
import StudentContactsCard from '@/modules/students/components/StudentContactsCard'

// The signed-in person's own record, read-only (Settings → Your details).
// Staff: their staff record + employment. Students: their student record + class.
// Admin accounts with no staff / student record: nothing (Settings hides the section).
export default function MyDetails({ profile }) {
  const { staff, student } = profile
  const postings = staff?.postings ?? []
  const enrollment = student?.enrollments?.[0] ?? null

  if (staff) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        <StaffPersonalCard staff={staff} />
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Employment</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {postings.length === 0 && <p className="text-sm text-muted-foreground">No active posting.</p>}
            {postings.map((p) => (
              <div key={p.id} className="grid grid-cols-2 gap-4">
                <Field label="Campus" value={p.campus?.name} />
                <Field label="Employee No" value={p.employee_no} />
                <Field label="Joining Date" value={formatDate(p.joining_date)} />
              </div>
            ))}
          </CardContent>
        </Card>
        <StaffContactsCard staff={staff} />
        <StaffQualificationsCard staff={staff} />
      </div>
    )
  }

  if (student) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        <StudentPersonalCard student={student} />
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Class</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4">
            <Field
              label="Class"
              value={enrollment ? <RichText text={classLabelText(enrollment.classGroup?.name, enrollment.section?.name)} ordinal /> : null}
            />
            <Field label="Session" value={enrollment?.session?.name} />
            <Field label="Class No" value={enrollment?.class_no} />
          </CardContent>
        </Card>
        <StudentAdmissionCard student={student} />
        <StudentContactsCard student={student} />
      </div>
    )
  }

  return null
}
