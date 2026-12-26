import { handleApiCall } from '@/lib/apiUtils'
import { getPrintBrandingApi } from '../api/printBranding.api'
import { assetUrl } from '@/lib/assetUrl'

// The branding answer of the server with absolute picture links.
export const mapPrintBranding = (b) => ({
  timetableTitleUrl:  assetUrl(b.timetableTitleUrl),
  assignmentTitleUrl: assetUrl(b.assignmentTitleUrl),
  watermarkUrl:       assetUrl(b.watermarkUrl),
  footerText:         b.footerText ?? null,
  // Timetable prints (step 59): each title picture + header / signer per print, "in force from"
  titles: {
    english:  assetUrl(b.titles?.english),
    urdu:     assetUrl(b.titles?.urdu),
    combined: assetUrl(b.titles?.combined),
  },
  timetablePrint: b.timetablePrint ?? null,
})

export const getPrintBrandingService = async (campusId) => {
  const result = await handleApiCall(() => getPrintBrandingApi(campusId), 'Failed to load print branding')
  if (!result.success) return result
  return { ...result, data: { branding: mapPrintBranding(result.data.branding) } }
}
