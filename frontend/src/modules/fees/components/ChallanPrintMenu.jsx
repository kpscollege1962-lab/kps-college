import { ChevronDown, Printer } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

const KINDS = [
  { value: 'bank', label: 'Bank challan (3 copies)', hint: 'Bank, school and student copies' },
  { value: 'cash', label: 'Cash challan + fee card', hint: 'School copy and the student’s fee card' },
]

// Print a fee challan as a bank challan or a cash challan with the fee card (useFeePrintouts
// variant). The one the Printouts design gives is marked "usual".
// label = the button's text (none = a printer icon only); size / variant = the button's look.
export default function ChallanPrintMenu({ onPrint, usual = 'bank', disabled, label, size = 'sm', variant = 'outline', className, align = 'end' }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(buttonVariants({ size, variant }), className)} disabled={disabled}
        title="Print the challan: bank challan or cash challan with the fee card">
        <Printer className={cn(label ? 'mr-1.5' : '', size === 'xs' ? 'size-3' : 'size-3.5')} />
        {label}
        <ChevronDown className={cn('ml-1', size === 'xs' ? 'size-3' : 'size-3.5')} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align}>
        {KINDS.map((k) => (
          <DropdownMenuItem key={k.value} onClick={() => onPrint(k.value)}>
            <div className="flex flex-col">
              <span>{k.label}{usual === k.value ? <span className="ml-1.5 text-xs text-muted-foreground">(usual)</span> : null}</span>
              <span className="text-xs text-muted-foreground">{k.hint}</span>
            </div>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
