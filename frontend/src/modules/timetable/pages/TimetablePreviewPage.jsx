import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ArrowLeft, RefreshCw, Printer, Settings2, CalendarRange } from 'lucide-react'
import { toast } from 'sonner'
import { format, parseISO } from 'date-fns'
import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'
import CampusFilter from '@/shells/portal/components/CampusFilter'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Skeleton } from '@/components/ui/skeleton'
import { useTimetablePreview } from '../hooks/useTimetablePreview'
import { usePrintScale } from '../hooks/usePrintScale'
import { useCampusPrintBranding } from '../hooks/useCampusPrintBranding'
import { getTempService } from '../services/timetable.service'
import ClassWisePreview   from '../components/preview/ClassWisePreview'
import StaffWisePreview   from '../components/preview/StaffWisePreview'
import SubjectWisePreview from '../components/preview/SubjectWisePreview'
import PrintSettingsDialog from '../components/preview/PrintSettingsDialog'
import '../styles/timetable-preview-print.css'

const LoadingSkeleton = () => (
  <div className="space-y-2">
    {Array.from({ length: 4 }).map((_, i) => (
      <Skeleton key={i} className="h-10 w-full rounded-lg" />
    ))}
  </div>
)

const ErrorState = ({ message }) => (
  <p className="text-center text-sm text-muted-foreground py-12">{message}</p>
)

const longDate = (d) => format(parseISO(d), 'd MMMM yyyy')
const shortDay = (d) => format(parseISO(d), 'EEE d MMM yyyy')

// Super Admin / School Admin pick the campus (filter in the header); everyone else: their own.
// The page starts afresh on each campus (key), so nothing of one campus is ever saved on another.
// ?temp=<id>: preview / print a temporary timetable instead of the normal one.
export default function TimetablePreviewPage() {
  const scope = useCampusScope()
  const [params] = useSearchParams()
  const tempId = Number(params.get('temp')) || 0
  if (!scope.campusId) return <p className="py-10 text-center text-sm text-muted-foreground">Loading campuses…</p>
  return (
    <TimetablePreview
      key={`${scope.campusId}-${tempId}`}
      campusId={scope.campusId}
      tempId={tempId}
      campusFilter={tempId ? null : <CampusFilter scope={scope} />}
    />
  )
}

function TimetablePreview({ campusId, tempId, campusFilter }) {
  const navigate = useNavigate()
  const ability = useAbility(AbilityContext)
  const canManage = ability.can('manage', 'Timetable')

  const { activeSession } = useSessionContext()
  const sessionId = activeSession?.id ?? null

  const [activeTab, setActiveTab] = useState('class')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [temp, setTemp] = useState(null)

  // Print branding: title, watermark and footer come from the campus (Campuses → Edit); which
  // title and who signs each print, and the "in force from" date, from Print settings here.
  const branding = useCampusPrintBranding(campusId)
  const { watermarkUrl, footerText } = branding

  const {
    classData, classLoading, classError, fetchClassWise,
    staffData, staffLoading, staffError, fetchStaffWise,
    subjectData, subjectLoading, subjectError, fetchSubjectWise,
  } = useTimetablePreview()

  const { gridRef, print } = usePrintScale()

  useEffect(() => {
    if (!tempId) return undefined
    let alive = true
    getTempService(campusId, tempId).then((r) => {
      if (!alive) return
      if (r.success) setTemp(r.data.temp)
      else toast.error(r.message)
    })
    return () => { alive = false }
  }, [campusId, tempId])

  // Refetch on mount and whenever the active session changes. Also refetch
  // staff/subject tabs if they were already loaded, so a session switch
  // refreshes whichever tabs the user has visited, not just the default one.
  useEffect(() => {
    fetchClassWise(campusId, sessionId, tempId)
    if (staffData !== null) fetchStaffWise(campusId, sessionId, tempId)
    if (subjectData !== null) fetchSubjectWise(campusId, sessionId, tempId)
  }, [campusId, sessionId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (classError) toast.error(classError) }, [classError])
  useEffect(() => { if (staffError) toast.error(staffError) }, [staffError])
  useEffect(() => { if (subjectError) toast.error(subjectError) }, [subjectError])

  const handleTabChange = (tab) => {
    setActiveTab(tab)
    if (tab === 'staff' && staffData === null) fetchStaffWise(campusId, sessionId, tempId)
    if (tab === 'subject' && subjectData === null) fetchSubjectWise(campusId, sessionId, tempId)
  }

  const handleRefresh = () => {
    fetchClassWise(campusId, sessionId, tempId)
    if (staffData !== null) fetchStaffWise(campusId, sessionId, tempId)
    if (subjectData !== null) fetchSubjectWise(campusId, sessionId, tempId)
  }

  // Bottom-left line of the print: the normal timetable's "in force from" date, or the dates of
  // the temporary timetable.
  const effectiveFrom = branding.timetablePrint?.effectiveFrom ?? null
  const dateLine = tempId
    ? (temp ? `Temporary timetable${temp.title ? ` (${temp.title})` : ''} for ${temp.dates.map(shortDay).join(', ')}` : null)
    : effectiveFrom ? `In force from ${longDate(effectiveFrom)}` : null
  const printProps = (key) => {
    const { titleUrl, signer } = branding.forReport(key)
    return { titleUrl, signer, watermarkUrl, footerText, dateLine }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon-sm" onClick={() => navigate(tempId ? `/portal/timetable?temp=${tempId}` : '/portal/timetable')}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-xl font-bold">{tempId ? 'Temporary timetable preview' : 'Timetable Preview'}</h1>
            <p className="text-xs text-muted-foreground">
              {tempId
                ? (temp ? <><CalendarRange className="mr-1 inline size-3.5" />{temp.title} · {temp.dates.map(shortDay).join(', ')}{temp.status !== 'issued' ? ' · draft' : ''}</> : 'Loading…')
                : (activeSession?.name ?? 'No session selected')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {campusFilter}
          <Button variant="ghost" size="icon-sm" onClick={handleRefresh} title="Refresh">
            <RefreshCw className="h-4 w-4" />
          </Button>
          {canManage && branding.loaded && (
            <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)} className="gap-1.5" title="Header, who signs each print, in force from">
              <Settings2 className="h-3.5 w-3.5" />
              Print settings
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={print} className="gap-1.5">
            <Printer className="h-3.5 w-3.5" />
            Print
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList>
          <TabsTrigger value="class">Class-wise</TabsTrigger>
          <TabsTrigger value="staff">Teacher-wise</TabsTrigger>
          <TabsTrigger value="subject">Subject-wise</TabsTrigger>
        </TabsList>

        <TabsContent value="class">
          {classLoading
            ? <LoadingSkeleton />
            : classError
              ? <ErrorState message={classError} />
              : classData
                ? (
                  <ClassWisePreview
                    periods={classData.periods}
                    rows={classData.rows}
                    printRef={gridRef}
                    {...printProps('class')}
                  />
                )
                : null}
        </TabsContent>

        <TabsContent value="staff">
          {staffLoading
            ? <LoadingSkeleton />
            : staffError
              ? <ErrorState message={staffError} />
              : staffData
                ? (
                  <StaffWisePreview
                    staff={staffData}
                    periods={classData?.periods ?? []}
                    printRef={gridRef}
                    {...printProps('staff')}
                  />
                )
                : null}
        </TabsContent>

        <TabsContent value="subject">
          {subjectLoading
            ? <LoadingSkeleton />
            : subjectError
              ? <ErrorState message={subjectError} />
              : subjectData
                ? (
                  <SubjectWisePreview
                    subjects={subjectData}
                    periods={classData?.periods ?? []}
                    printRef={gridRef}
                    {...printProps('subject')}
                  />
                )
                : null}
        </TabsContent>
      </Tabs>

      {canManage && (
        <PrintSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} campusId={campusId} branding={branding} />
      )}
    </div>
  )
}
