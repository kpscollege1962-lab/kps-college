import { useEffect, useRef, useState } from 'react'
import { useEnrollments } from '../hooks/useEnrollments'
import EnrollmentsHeader from '../components/EnrollmentsHeader'
import EnrollmentCreateForm from '../components/EnrollmentCreateForm'
import { DataTable } from '@/components/ui/data-table'
import { getEnrollmentColumns } from '../components/enrollments.columns'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Pagination } from '@/components/ui/pagination'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { StatusDialog, ChangeClassDialog, DeleteDialog } from '../components/EnrollmentDialogs'

export default function EnrollmentsPage() {
  const {
    // reference data
    sessionName, campuses, classes, sections, classesLoading,
    // filters
    campusFilter, classFilter, sectionFilter, statusFilter, search,
    handleCampusFilterChange, handleClassFilterChange,
    handleSectionFilterChange, handleStatusFilterChange,
    handleSearchChange, triggerSearchFetch,
    handlePageChange, handleLimitChange,
    // list
    enrollments, total, page, limit, loading, error,
    fetchEnrollments,
    // crud
    canEnroll, saving,
    createEnrollment,
  } = useEnrollments()

  // ── Dialog state (page-local only) ───────────────────────────────────────
  const [isCreateOpen,  setIsCreateOpen]  = useState(false)
  const [createError,   setCreateError]   = useState(null)
  // row action: { kind: 'class' | 'withdrawn' | 'transferred' | 'active' | 'delete', enrollment }
  const [action, setAction] = useState(null)
  const closeAction = () => setAction(null)
  const actionDone = () => { setAction(null); fetchEnrollments({}) }

  // ── Search debounce ───────────────────────────────────────────────────────
  const isFirstRender = useRef(true)
  // the newest version: the session or a filter may change before the second is over
  const searchNow = useRef(triggerSearchFetch)
  useEffect(() => { searchNow.current = triggerSearchFetch }, [triggerSearchFetch])
  useEffect(() => {
    if (isFirstRender.current) { isFirstRender.current = false; return }
    const timer = setTimeout(() => searchNow.current(search), 1000)
    return () => clearTimeout(timer)
  }, [search])

  // ── Create handlers ───────────────────────────────────────────────────────
  const handleOpenCreate = () => {
    setCreateError(null)
    setIsCreateOpen(true)
  }

  const handleCreateDialogChange = (open) => {
    if (!open) setCreateError(null)
    setIsCreateOpen(open)
  }

  const handleCreateSubmit = async (studentId) => {
    const result = await createEnrollment(studentId)
    if (result.success) {
      setIsCreateOpen(false)
      setCreateError(null)
    } else {
      setCreateError(result.message)
    }
  }

  // ── Context display for the form ──────────────────────────────────────────
  // Derive human-readable labels from filter IDs for the form's context summary
  const selectedCampus  = campuses.find(c => String(c.id) === campusFilter)  ?? null
  const selectedClass   = classes.find(c  => String(c.id) === classFilter)   ?? null
  const selectedSection = sections.find(s => String(s.id) === sectionFilter) ?? null

  const columns = getEnrollmentColumns({ page, limit, onAction: (kind, enrollment) => setAction({ kind, enrollment }) })

  return (
    <div className="space-y-6">

      <EnrollmentsHeader
        sessionName={sessionName}
        total={total}
        loading={loading}
        onAddClick={handleOpenCreate}
        onRefresh={() => fetchEnrollments({})}
        search={search}
        onSearchChange={handleSearchChange}
        statusFilter={statusFilter}
        onStatusFilterChange={handleStatusFilterChange}
        campuses={campuses}
        campusFilter={campusFilter}
        onCampusFilterChange={handleCampusFilterChange}
        classes={classes}
        classesLoading={classesLoading}
        classFilter={classFilter}
        onClassFilterChange={handleClassFilterChange}
        sections={sections}
        sectionFilter={sectionFilter}
        onSectionFilterChange={handleSectionFilterChange}
        canEnroll={canEnroll}
      />

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : (
        <DataTable
          columns={columns}
          data={enrollments}
          loading={loading}
          searchable={false}
          pageSize={limit}
          emptyMessage="No enrollments found."
        />
      )}

      <Pagination
        page={page}
        total={total}
        limit={limit}
        onPageChange={handlePageChange}
        onLimitChange={handleLimitChange}
        loading={loading}
      />

      {/* Enrollment create dialog */}
      <Dialog open={isCreateOpen} onOpenChange={handleCreateDialogChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Enroll Student</DialogTitle>
          </DialogHeader>
          <EnrollmentCreateForm
            campus={selectedCampus}
            classGroup={selectedClass}
            section={selectedSection}
            isUnsectioned={sections.length === 0}
            onSubmit={handleCreateSubmit}
            onCancel={() => setIsCreateOpen(false)}
            saving={saving}
            error={createError}
          />
        </DialogContent>
      </Dialog>

      {/* Row actions: a leaving student is marked (never deleted); delete only a wrong entry */}
      <StatusDialog
        key={action && ['withdrawn', 'transferred', 'active'].includes(action.kind) ? `${action.enrollment.id}-${action.kind}` : 'status'}
        enrollment={action && ['withdrawn', 'transferred', 'active'].includes(action.kind) ? action.enrollment : null}
        initialStatus={action?.kind === 'transferred' ? 'transferred' : 'withdrawn'}
        onClose={closeAction}
        onDone={actionDone}
      />
      <ChangeClassDialog
        key={action?.kind === 'class' ? `class-${action.enrollment.id}` : 'class'}
        enrollment={action?.kind === 'class' ? action.enrollment : null}
        onClose={closeAction}
        onDone={actionDone}
      />
      <DeleteDialog
        enrollment={action?.kind === 'delete' ? action.enrollment : null}
        onClose={closeAction}
        onDone={actionDone}
        onMarkLeft={(enrollment) => setAction({ kind: 'withdrawn', enrollment })}
      />

    </div>
  )
}
