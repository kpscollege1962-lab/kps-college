import { useEffect } from 'react'
import { cn } from '@/lib/utils'
import { brandingFor, useReportLook } from './reportLook'

// The campus title (letterhead picture) at the top of every printed report; the campus name when
// the campus has no title picture. titleUrl / branding from useSheetBranding(campusId) of the page.
// Inside the report print window the header chosen there wins (English / Urdu / both titles, the
// campus name, or none); the branding is told to the window (footer text, which titles exist).
export default function ReportTitle({ titleUrl, branding: own, campusName, maxHeight = '24mm', className }) {
  const look = useReportLook()
  const branding = own ?? brandingFor(titleUrl)
  const register = look?.register
  useEffect(() => {
    if (register && branding) register(branding)
  }, [register, branding])
  const header = look?.header ?? 'default'
  const name = campusName ?? branding?.campusName
  if (header === 'none') return null
  if (header === 'name') return name ? <h1 data-report-title="" className={cn('mb-2 text-center text-lg font-bold uppercase', className)}>{name}</h1> : null
  const url = ['english', 'urdu', 'combined'].includes(header) ? branding?.titles?.[header] || titleUrl : titleUrl
  if (url) return <img data-report-title="" src={url} alt="" className={cn('mb-2 w-full object-contain', className)} style={{ maxHeight }} />
  if (!name) return null
  return <h1 data-report-title="" className={cn('mb-2 text-center text-lg font-bold uppercase', className)}>{name}</h1>
}
