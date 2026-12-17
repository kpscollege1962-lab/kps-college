import { cn } from '@/lib/utils'
import { STATUS } from '../utils/requestFormat'

export default function StatusPill({ status }) {
  const s = STATUS[status] ?? { label: status, className: 'bg-muted' }
  return <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium', s.className)}>{s.label}</span>
}
