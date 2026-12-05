import { handleApiCall } from '@/lib/apiUtils'
import { getPrintBrandingApi } from '../api/printBranding.api'
import { assetUrl } from '@/lib/assetUrl'


export const getPrintBrandingService = async (campusId) => {
  const result = await handleApiCall(() => getPrintBrandingApi(campusId), 'Failed to load print branding')
  if (!result.success) return result

  const b = result.data.branding
  return {
    ...result,
    data: {
      branding: {
        timetableTitleUrl:  assetUrl(b.timetableTitleUrl),
        assignmentTitleUrl: assetUrl(b.assignmentTitleUrl),
        watermarkUrl:       assetUrl(b.watermarkUrl),
        footerText:         b.footerText ?? null,
      },
    },
  }
}