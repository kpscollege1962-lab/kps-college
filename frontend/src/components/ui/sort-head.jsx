import { ChevronUpIcon, ChevronDownIcon, ChevronsUpDownIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

// A sortable table heading (same arrows as the Students' profile table). `sort` = useTableSort(),
// `k` = the getter key. Click = sort by this column; Shift + click = add it as a further sort.
// Without `sort` (or `k`) it is a plain heading.
export function SortHead({ sort, k, children, className, ...rest }) {
  if (!sort || !k) return <th className={className} {...rest}>{children}</th>
  const dir = sort.dirOf(k)
  const order = sort.orderOf(k)
  const right = /\btext-right\b/.test(className || '')
  const center = /\btext-center\b/.test(className || '')
  return (
    <th className={className} aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'} {...rest}>
      <button type="button" title="Sort (Shift + click: sort by this too)"
        onClick={(e) => sort.toggle(k, e.shiftKey)}
        className={cn('inline-flex select-none items-center gap-1 hover:text-foreground', right && 'flex-row-reverse', center && 'justify-center', dir && 'text-foreground')}>
        <span>{children}</span>
        <span className="inline-flex items-center text-muted-foreground/60 print:hidden">
          {dir === 'asc' ? <ChevronUpIcon className="size-3.5" /> : dir === 'desc' ? <ChevronDownIcon className="size-3.5" /> : <ChevronsUpDownIcon className="size-3.5" />}
          {order > 0 && dir && <sup className="text-[9px] font-semibold">{order}</sup>}
        </span>
      </button>
    </th>
  )
}
