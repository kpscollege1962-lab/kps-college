import { useState, useEffect, useCallback } from 'react'
import { getPrintBrandingService, mapPrintBranding } from '@/modules/campuses/services/printBranding.service'

// Reads the campus's printed-timetable branding (set on the Campuses page + the timetable
// preview's print settings):
//   titleUrl     → the image of the campus's title variant (or null)
//   watermarkUrl → the campus watermark (or null)
//   footerText   → free text at the bottom of the printout (or null)
//   timetablePrint → { effectiveFrom, signers, reports { class|staff|subject|rota: { title, signer } } }
//   forReport(key) → { titleUrl, signer } of one print
//   replace(serverBranding) → after saving the print settings
// Another campus's letterhead is never shown while this campus's loads (the answer is kept with
// the campus it belongs to).
export const useCampusPrintBranding = (campusId) => {
  const [state, setState] = useState({ campusId: null, data: null })

  useEffect(() => {
    if (!campusId) return undefined
    let alive = true
    getPrintBrandingService(campusId).then((r) => {
      if (!alive) return
      if (!r.success) {
        console.warn('Could not load the print branding for campus', campusId, '-', r.message)
        return
      }
      setState({ campusId, data: r.data.branding })
    })
    return () => { alive = false }
  }, [campusId])

  const b = state.campusId === campusId ? state.data : null

  const forReport = useCallback((key) => {
    const r = b?.timetablePrint?.reports?.[key]
    const titleUrl = !r ? (b?.timetableTitleUrl ?? null) : r.title === 'none' ? null : (b?.titles?.[r.title] ?? null)
    return { titleUrl, signer: r ? (r.signer ?? null) : null }
  }, [b])

  const replace = useCallback((server) => setState({ campusId, data: mapPrintBranding(server) }), [campusId])

  return {
    titleUrl: b?.timetableTitleUrl ?? null,
    watermarkUrl: b?.watermarkUrl ?? null,
    footerText: b?.footerText ?? null,
    titles: b?.titles ?? {},
    timetablePrint: b?.timetablePrint ?? null,
    loaded: Boolean(b),
    forReport,
    replace,
  }
}
