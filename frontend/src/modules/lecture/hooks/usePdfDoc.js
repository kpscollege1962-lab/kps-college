import { useEffect, useState } from 'react'
import { assetUrl } from '@/lib/assetUrl'
import { openPdf } from '../lib/pdf'

// Opens the PDF at `url` (null = nothing). The answer is tied to the url, so an old file never
// shows under a new one. The document is destroyed when the url changes or the page closes.
export const usePdfDoc = (url) => {
  const [state, setState] = useState({ url: null, doc: null, error: null })
  useEffect(() => {
    if (!url) return undefined
    let alive = true
    let opened = null
    openPdf(assetUrl(url))
      .then((doc) => {
        opened = doc
        if (alive) setState({ url, doc, error: null })
        else doc.destroy()
      })
      .catch(() => { if (alive) setState({ url, doc: null, error: 'The PDF could not be opened (the file may be missing or damaged).' }) })
    return () => { alive = false; opened?.destroy() }
  }, [url])
  const current = state.url === url
  return {
    doc: current ? state.doc : null,
    error: current ? state.error : null,
    loading: Boolean(url) && !current,
    numPages: current && state.doc ? state.doc.numPages : 0,
  }
}

// Height / width of each page of a document (pages may differ), loaded as needed.
export const usePageAspect = (doc, pageNo, fallback = 1.414) => {
  const [state, setState] = useState({ key: null, aspect: fallback })
  const key = doc ? `${doc.fingerprints?.[0] ?? 'doc'}|${pageNo}` : null
  useEffect(() => {
    if (!doc || !pageNo) return undefined
    let alive = true
    doc.getPage(pageNo).then((page) => {
      const v = page.getViewport({ scale: 1 })
      if (alive) setState({ key, aspect: v.height / v.width })
    }).catch(() => {})
    return () => { alive = false }
  }, [doc, pageNo, key])
  return state.key === key ? state.aspect : (state.aspect || fallback)
}
