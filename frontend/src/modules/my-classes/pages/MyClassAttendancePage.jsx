import { useParams, useSearchParams } from 'react-router'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import RegisterEditor from '@/modules/attendance/components/RegisterEditor'
import MonthlyRecord from '@/modules/attendance/components/MonthlyRecord'

// Class page → Attendance tab: the form master (Period 1 teacher) takes and submits the class's
// attendance ("Daily register") and checks a whole month of it ("Monthly record", ?view=month).
// The server refuses anyone else.
export default function MyClassAttendancePage() {
  const { sectionId } = useParams()
  const { activeRole } = useRoleContext()
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'month' ? 'month' : 'day'
  const setView = (v) => {
    const next = new URLSearchParams(params)
    next.delete('date')
    next.delete('month')
    if (v === 'month') next.set('view', 'month')
    else next.delete('view')
    setParams(next, { replace: true })
  }
  return (
    <div className="space-y-4">
      <Tabs value={view} onValueChange={setView}>
        <TabsList>
          <TabsTrigger value="day">Daily register</TabsTrigger>
          <TabsTrigger value="month">Monthly record</TabsTrigger>
        </TabsList>
      </Tabs>
      {view === 'month'
        ? <MonthlyRecord campusId={activeRole?.campusId} sectionId={Number(sectionId)} />
        : <RegisterEditor campusId={activeRole?.campusId} sectionId={Number(sectionId)} />}
    </div>
  )
}
