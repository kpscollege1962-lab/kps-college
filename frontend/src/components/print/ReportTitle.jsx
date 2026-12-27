import { cn } from '@/lib/utils'

// The campus title (letterhead picture) at the top of every printed report; the campus name when
// the campus has no title picture. titleUrl from useSheetBranding(campusId) of the page.
export default function ReportTitle({ titleUrl, campusName, maxHeight = '24mm', className }) {
  if (titleUrl) return <img src={titleUrl} alt="" className={cn('mb-2 w-full object-contain', className)} style={{ maxHeight }} />
  if (!campusName) return null
  return <h1 className={cn('mb-2 text-center text-lg font-bold uppercase', className)}>{campusName}</h1>
}
