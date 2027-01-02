import { useEffect, useState, useRef } from 'react'
import { useStudents } from '../hooks/useStudents'
import StudentsHeader from '../components/StudentsHeader'
import StudentDialog from '../components/StudentDialog'
import { DataTable } from '@/components/ui/data-table'
import { getStudentColumns } from '../components/students.columns'
import { Pagination } from '@/components/ui/pagination'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'
import CampusFilter from '@/shells/portal/components/CampusFilter'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { useClasses } from '@/modules/classes/hooks/useClasses'
import StudentsFilters from '../components/StudentsFilters'

// The filters as API params (every key present so an old value never sticks).
const paramsOf = (f, sessionId, campusId) => (f.view === 'register'
  ? { view: 'register', registerLevel: f.register || undefined, academicLevel: undefined, classGroupId: undefined, sectionId: undefined, sessionId: undefined, campusId: undefined }
  : { view: 'current', registerLevel: undefined, academicLevel: f.level || undefined, classGroupId: f.classId || undefined, sectionId: f.sectionId || undefined, sessionId, campusId: campusId || undefined })

export default function StudentsPage() {
  const {
    students,
    total,
    page,
    limit,
    loading,
    error,
    saving,
    fetchStudents,
    createStudent,
  } = useStudents()

  const [studentDialog, setStudentDialog]     = useState({ open: false, data: null })
  const [formError, setFormError]             = useState(null)
  const [formFieldErrors, setFormFieldErrors] = useState({})

  const [search, setSearch]   = useState('')
  // The students of the session picked in the sidebar by default (an old session keeps everybody who
  // studied in it, promoted ones marked with where they are now); or the admission registers. Super Admin / School
  // Admin: both campuses together (Campus column) or one campus (then also the class filter).
  const [picked, setPicked]   = useState({ view: 'current', level: '', classId: '', sectionId: '', register: '', sessionId: null })
  const searchRef             = useRef('')
  const isFirstRender         = useRef(true)
  const scope = useCampusScope({ allowAll: true, defaultAll: true })
  const { activeSession } = useSessionContext()
  const campusId = scope.campusId // null = both campuses
  const sessionId = activeSession?.id ?? null
  // a class belongs to ONE session: after a session switch no class / section is picked
  const filters = picked.sessionId === sessionId ? picked : { ...picked, classId: '', sectionId: '' }
  const { classes, fetchClasses } = useClasses(campusId, sessionId)

  useEffect(() => {
    if (!sessionId) return
    fetchStudents({ ...paramsOf(filters, sessionId, campusId), page: 1 })
    if (campusId) fetchClasses()
  }, [sessionId, campusId]) // eslint-disable-line react-hooks/exhaustive-deps

  const changeFilters = (patch) => {
    const next = { ...filters, ...patch, sessionId }
    setPicked(next)
    fetchStudents({ ...paramsOf(next, sessionId, campusId), page: 1 })
  }

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    searchRef.current = search
    const timer = setTimeout(() => {
      if (searchRef.current === search) {
        fetchStudents({ search: search || undefined, page: 1 })
      }
    }, 1000)
    return () => clearTimeout(timer)
  }, [search]) // eslint-disable-line react-hooks/exhaustive-deps

  const handlePageChange  = (newPage)  => fetchStudents({ page: newPage })
  const handleLimitChange = (newLimit) => fetchStudents({ limit: newLimit, page: 1 })

  const openCreate = () => {
    setFormError(null)
    setFormFieldErrors({})
    setStudentDialog({ open: true, data: null })
  }

  const handleDialogOpenChange = (open) => {
    if (!open) {
      setFormError(null)
      setFormFieldErrors({})
    }
    setStudentDialog((prev) => ({ ...prev, open }))
  }

  const handleFormSubmit = async (data) => {
    const result = await createStudent(data)
    if (result.success) {
      setStudentDialog({ open: false, data: null })
    } else {
      setFormError(result.message)
      const fe = result.data?.errors?.fieldErrors ?? result.data?.fieldErrors ?? {}
      setFormFieldErrors(fe)
    }
  }

  const columns = getStudentColumns({ page, limit, view: filters.view, register: filters.register, showCampus: scope.isAll, ownCampusId: scope.canPick ? null : campusId })
  // another campus: its own classes, so the class / section filters start empty
  const changeCampus = (v) => {
    setPicked((f) => ({ ...f, classId: '', sectionId: '' }))
    scope.setCampus(v)
  }

  return (
    <div className="space-y-6">

      <StudentsHeader
        total={total}
        loading={loading}
        onAddClick={openCreate}
        onRefresh={() => fetchStudents({ search: search || undefined, ...paramsOf(filters, sessionId, campusId), page: 1 })}
        search={search}
        onSearchChange={setSearch}
        filters={(
          <>
            {filters.view === 'current' && <CampusFilter scope={scope} onChange={changeCampus} className="h-7 w-44" />}
            <StudentsFilters f={filters} onChange={changeFilters} classes={classes} classesAvailable={Boolean(campusId)} sessionName={activeSession?.name} />
          </>
        )}
      />

      <StudentDialog
        open={studentDialog.open}
        onOpenChange={handleDialogOpenChange}
        initialData={studentDialog.data}
        onSubmit={handleFormSubmit}
        saving={saving}
        error={formError}
        fieldErrors={formFieldErrors}
      />

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : (
        <DataTable
          columns={columns}
          data={students}
          loading={loading}
          searchable={false}
          pageSize={limit}
          emptyMessage="No students found."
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

    </div>
  )
}
