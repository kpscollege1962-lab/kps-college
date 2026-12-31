import { Fragment } from 'react'
import { ChevronDown, Printer } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
  DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

const KINDS = [
  { value: 'bank', label: 'Bank challan (3 copies)' },
  { value: 'cash', label: 'Cash challan + fee card' },
]
const MODES = [
  { suffix: '', label: 'Combined', hint: 'One challan with every fee' },
  { suffix: ':split', label: 'Individual', hint: 'A slip each: Fees · Facilities (transport …) · Fines' },
]
// "Only one slip": students whose challan has it (the rest are left out)
const ONLY = [
  { key: 'fees', label: 'Fees slip', hint: 'Tuition and other fees, arrears, late fine' },
  { key: 'facilities', label: 'Facilities slip', hint: 'Transport, tour …' },
  { key: 'fines', label: 'Fines slip', hint: 'Fines only' },
]

// Print a fee challan as a bank challan or a cash challan with the fee card (useFeePrintouts
// variant), Combined (one challan), Individual (a slip per fee category, ':split') or only one of
// the slips (':split:fees' | ':split:facilities' | ':split:fines'). The kind the
// Printouts design gives is marked "usual".
// label = the button's text (none = a printer icon only); size / variant = the button's look.
export default function ChallanPrintMenu({ onPrint, usual = 'bank', disabled, label, size = 'sm', variant = 'outline', className, align = 'end' }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(buttonVariants({ size, variant }), className)} disabled={disabled}
        title="Print the challan: bank challan or cash challan with the fee card, combined or a slip per category">
        <Printer className={cn(label ? 'mr-1.5' : '', size === 'xs' ? 'size-3' : 'size-3.5')} />
        {label}
        <ChevronDown className={cn('ml-1', size === 'xs' ? 'size-3' : 'size-3.5')} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="min-w-64">
        {KINDS.map((k, i) => (
          <Fragment key={k.value}>
            {i > 0 && <DropdownMenuSeparator />}
            <DropdownMenuGroup>
              <DropdownMenuLabel className="text-xs">
                {k.label}{usual === k.value ? <span className="ml-1.5 font-normal text-muted-foreground">(usual)</span> : null}
              </DropdownMenuLabel>
              {MODES.map((m) => (
                <DropdownMenuItem key={m.suffix || 'all'} onClick={() => onPrint(`${k.value}${m.suffix}`)}>
                  <div className="flex flex-col">
                    <span>{m.label}</span>
                    <span className="text-xs text-muted-foreground">{m.hint}</span>
                  </div>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <div className="flex flex-col">
                    <span>Only one slip</span>
                    <span className="text-xs text-muted-foreground">Just transport, just fines …</span>
                  </div>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="min-w-56">
                  {ONLY.map((o) => (
                    <DropdownMenuItem key={o.key} onClick={() => onPrint(`${k.value}:split:${o.key}`)}>
                      <div className="flex flex-col">
                        <span>{o.label}</span>
                        <span className="text-xs text-muted-foreground">{o.hint}</span>
                      </div>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </DropdownMenuGroup>
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
