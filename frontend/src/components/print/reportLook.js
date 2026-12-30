import { createContext, useContext } from 'react'

// The report print window's choices for the report inside it (header picture, footer …).
// null = printed without the window (no choice: the report's own title).
export const ReportLookContext = createContext(null)
export const useReportLook = () => useContext(ReportLookContext)

export const HEADER_CHOICES = [
  ['default', 'Title picture (usual)'],
  ['english', 'English title picture'],
  ['urdu', 'Urdu title picture'],
  ['combined', 'English + Urdu title picture'],
  ['name', 'Campus name in letters (no picture)'],
  ['none', 'No header'],
]
export const FOOTER_CHOICES = [
  ['none', 'No footer'],
  ['campus', 'Campus footer (campus settings)'],
  ['custom', 'Type a footer'],
]
export const PAPERS = [['A4', 'A4'], ['Legal', 'Legal'], ['Letter', 'Letter'], ['A3', 'A3'], ['A5', 'A5']]
// paper sizes in mm (standing)
export const PAPER_MM = { A4: [210, 297], Legal: [216, 356], Letter: [216, 279], A3: [297, 420], A5: [148, 210] }
export const DEFAULT_LOOK = { header: 'default', footer: 'none', footerText: '', printedOn: true, pageNumbers: true, paper: 'A4', orientation: 'auto', scale: 100, margin: 8 }

// Every campus branding loaded by useSheetBranding, by its title picture: a report that only got
// `titleUrl` still knows the campus's other titles / footer in the print window.
const brandings = new Map()
export const rememberBranding = (b) => { if (b?.titleUrl) brandings.set(b.titleUrl, b) }
export const brandingFor = (titleUrl) => (titleUrl ? brandings.get(titleUrl) ?? null : null)
