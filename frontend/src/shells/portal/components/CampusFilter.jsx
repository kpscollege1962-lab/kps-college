import { Building2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

// The campus filter of a page for Super Admin / School Admin (see useCampusScope). Campus accounts
// never see it. `scope` = what useCampusScope returned; onChange (optional) replaces setCampus.
export default function CampusFilter({ scope, onChange, className, reset = false }) {
  if (!scope?.canPick || !scope.campuses.length) return null
  const label = (v) => (v === 'all' ? 'Both campuses' : scope.campusName(v) || 'Campus')
  return (
    <Select
      value={scope.value ? String(scope.value) : ''}
      onValueChange={(v) => (onChange ? onChange(v === 'all' ? 'all' : Number(v)) : scope.setCampus(v === 'all' ? 'all' : Number(v), { reset }))}
    >
      <SelectTrigger className={cn('h-8 w-48 text-sm', className)} aria-label="Campus">
        <Building2 className="size-4 shrink-0 text-muted-foreground" />
        <SelectValue>{label}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {scope.allowAll && <SelectItem value="all">Both campuses</SelectItem>}
        {scope.campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}
