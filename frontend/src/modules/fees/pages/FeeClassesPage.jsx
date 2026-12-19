import { useEffect, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router'
import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { ArrowLeft, Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { useClasses } from '@/modules/classes/hooks/useClasses'
import { useFeeClassStudents } from '../hooks/useFeeClassStudents'
import { useFeeChallans } from '../hooks/useFeeChallans'
import ClassFeeAssignmentModal from '../components/ClassFeeAssignmentModal'
import FeeClassCard from '../components/FeeClassCard'
import OpeningBalanceDialog from '../components/OpeningBalanceDialog'

const STATUS_CONFIG = {
  paid:      { label: 'Paid',      className: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border-0' },
  partial:   { label: 'Partial',   className: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-0' },
  unpaid:    { label: 'Unpaid',    className: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border-0' },
  overdue:   { label: 'Overdue',   className: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border-0' },
  cancelled: { label: 'Cancelled', className: 'bg-muted text-muted-foreground border-0' },
  carried:   { label: 'Carried forward', className: 'bg-muted text-muted-foreground border-0' },
}

export default function FeeClassesPage() {
  const { activeRole }              = useRoleContext()
  const { activeSession }           = useSessionContext()

  const outlet    = useOutletContext()
  // fee amounts and old dues: Campus Admin / admins; the Accountant only sees them
  const canEditFees = useAbility(AbilityContext).can('update', 'FeeStructure')
  const navigate  = useNavigate()
  const campusId  = outlet?.campusId ?? activeRole?.campusId
  const sessionId = activeSession?.id
  const campusQuery = outlet?.campusQuery ?? ''
  const openStudent = (enrollmentId) =>
    navigate(`/portal/fees/collect${campusQuery || '?'}${campusQuery ? '&' : ''}student=${enrollmentId}`)

  const { classes, loading: classesLoading, error: classesError, fetchClasses } = useClasses(campusId, sessionId)
  const {
    selectedClass,
    students,
    total,
    loading: studentsLoading,
    error: studentsError,
    fetchStudentsForClass,
    clearSelection,
  } = useFeeClassStudents(campusId, sessionId)

  const { challans, fetchChallans } = useFeeChallans(campusId)

  const [feeModalClass, setFeeModalClass] = useState(null)
  const [openingOpen, setOpeningOpen] = useState(false)

  useEffect(() => {
    if (campusId && sessionId) fetchClasses()
  }, [campusId, sessionId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch this month's challans for the selected class, to show status badges per student
  useEffect(() => {
    if (selectedClass && campusId && sessionId) {
      const now = new Date()
      fetchChallans({
        sessionId,
        classGroupId: selectedClass.id,
        month: now.getMonth() + 1,
        year: now.getFullYear(),
        limit: 100,
      })
    }
  }, [selectedClass, campusId, sessionId]) // eslint-disable-line react-hooks/exhaustive-deps

  const challanByEnrollmentId = new Map(challans.map((c) => [c.enrollmentId, c]))

  // ── Detail view: students within a selected class ────────────────────────
  if (selectedClass) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button size="icon-sm" variant="ghost" onClick={clearSelection}>
              <ArrowLeft className="size-4" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{selectedClass.name}</h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                {studentsLoading ? 'Loading…' : `${total} student${total !== 1 ? 's' : ''} enrolled`}
              </p>
            </div>
          </div>
        </div>

        {studentsLoading && (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        )}

        {!studentsLoading && studentsError && (
          <Alert variant="destructive">
            <AlertDescription>{studentsError}</AlertDescription>
          </Alert>
        )}

        {!studentsLoading && !studentsError && students.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-2 py-20 border border-dashed border-border rounded-2xl">
            <p className="text-sm font-medium text-foreground">No students enrolled in this class yet</p>
          </div>
        )}

        {!studentsLoading && !studentsError && students.length > 0 && (
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">Class No</th>
                  <th className="px-4 py-2.5 font-medium">Student</th>
                  <th className="px-4 py-2.5 font-medium">GR No</th>
                  <th className="px-4 py-2.5 font-medium">Section</th>
                  <th className="px-4 py-2.5 font-medium">This Month</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {students.map((enr) => {
                  const challan = challanByEnrollmentId.get(enr.id)
                  const config  = challan ? STATUS_CONFIG[challan.status] : null
                  return (
                    <tr
                      key={enr.id}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => openStudent(enr.id)}
                    >
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded">
                          {enr.class_no}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground">
                        {enr.student?.full_name ?? '—'}
                      </td>
                      <td className="px-4 py-3 font-mono">{enr.student?.gr_no ?? '—'}</td>
                      <td className="px-4 py-3">{enr.section?.name ?? '—'}</td>
                      <td className="px-4 py-3">
                        {config
                          ? <Badge className={config.className}>{config.label}</Badge>
                          : <span className="text-xs text-muted-foreground">No challan</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    )
  }

  // ── List view: all classes ────────────────────────────────────────────────
  const isEmpty = !classesLoading && !classesError && classes.length === 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Fee amounts per class</h2>
          <p className="text-sm text-muted-foreground mt-0.5">Set each class's fee heads and amounts, or open a class to see its students</p>
        </div>
        <div className="flex shrink-0 gap-2">
          {canEditFees && <Button size="sm" disabled={!classes.length} onClick={() => setFeeModalClass({ many: true })}>Set fees for classes</Button>}
          <Button size="sm" variant="outline" disabled={!classes.length} onClick={() => setOpeningOpen(true)}>Opening balance</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/portal/fees/fee-heads${campusQuery}`)}>
            <Settings className="size-3.5 mr-1.5" />
            Fee Heads
          </Button>
        </div>
      </div>

      {classesLoading && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      )}

      {!classesLoading && classesError && (
        <Alert variant="destructive">
          <AlertDescription>{classesError}</AlertDescription>
        </Alert>
      )}

      {isEmpty && (
        <div className="flex flex-col items-center justify-center gap-2 py-20 border border-dashed border-border rounded-2xl">
          <p className="text-sm font-medium text-foreground">No classes set up for this session yet</p>
        </div>
      )}

      {!classesLoading && !classesError && classes.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
          {classes.map((cls) => (
            <FeeClassCard
              key={cls.id}
              classGroup={cls}
              onViewStudents={() => fetchStudentsForClass(cls)}
            />
          ))}
        </div>
      )}

      <ClassFeeAssignmentModal
        open={!!feeModalClass}
        onOpenChange={(open) => !open && setFeeModalClass(null)}
        campusId={campusId}
        sessionId={sessionId}
        classGroup={feeModalClass?.many ? null : feeModalClass}
        classes={classes}
        onAssigned={() => fetchClasses()}
      />

      <OpeningBalanceDialog
        open={openingOpen}
        onOpenChange={setOpeningOpen}
        campusId={campusId}
        sessionId={sessionId}
        classes={classes}
        readOnly={!canEditFees}
      />
    </div>
  )
}