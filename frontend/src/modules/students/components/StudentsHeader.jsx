import { RefreshCw, Search } from 'lucide-react'
import { Can } from '@/casl/AbilityProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'

export default function StudentsHeader({
  total,
  loading,
  onAddClick,
  onRefresh,
  search,
  onSearchChange,
  filters,
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Students</h1>
        <p className="text-xs text-muted-foreground">
          {total} {total === 1 ? 'student' : 'students'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">

        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <Input
            placeholder="Search anything: name, GR No, CNIC, phone…"
            title="Searches every detail: name, GR No, father name / CNIC, B-Form, phones, contacts, email, address, admission no"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="h-7 w-52 sm:w-80 text-sm pl-8"
          />
        </div>

        {filters}

        <Tooltip>
          <TooltipTrigger>
            <Button size="icon-sm" variant="ghost" onClick={onRefresh} disabled={loading}>
              <RefreshCw className={loading ? 'animate-spin' : ''} />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="left">Refresh</TooltipContent>
        </Tooltip>

        <Can I="create" a="Student">
          <Button size="sm" onClick={onAddClick}>
            Add Student
          </Button>
        </Can>

      </div>
    </div>
  )
}
