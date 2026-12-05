// PDF.js, loaded only when a PDF is opened (keeps it out of the main bundle). The "legacy" build
// also works on older browsers of school computers.
let libPromise = null

export const loadPdfLib = () => {
  if (!libPromise) {
    libPromise = Promise.all([
      import('pdfjs-dist/legacy/build/pdf.mjs'),
      import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
    ]).then(([lib, worker]) => {
      lib.GlobalWorkerOptions.workerSrc = worker.default
      return lib
    }).catch((err) => { libPromise = null; throw err })
  }
  return libPromise
}

// Open a PDF from a url ('/uploads/...') or from a File / ArrayBuffer (before uploading).
export const openPdf = async (source) => {
  const lib = await loadPdfLib()
  const params = typeof source === 'string'
    ? { url: source }
    : { data: source instanceof ArrayBuffer ? new Uint8Array(source) : new Uint8Array(await source.arrayBuffer()) }
  return lib.getDocument({ ...params, isEvalSupported: false }).promise
}

// The PDF's bookmarks (outline) as chapters: [{ title, startPage, endPage }] (top level only).
export const outlineChapters = async (doc) => {
  const outline = await doc.getOutline().catch(() => null)
  if (!outline?.length) return []
  const starts = []
  for (const item of outline) {
    try {
      let dest = item.dest
      if (typeof dest === 'string') dest = await doc.getDestination(dest)
      if (!Array.isArray(dest) || !dest[0]) continue
      const index = typeof dest[0] === 'number' ? dest[0] : await doc.getPageIndex(dest[0])
      starts.push({ title: String(item.title ?? '').trim().slice(0, 200) || `Chapter ${starts.length + 1}`, startPage: index + 1 })
    } catch { /* a broken bookmark: skip it */ }
  }
  starts.sort((a, b) => a.startPage - b.startPage)
  return starts.map((c, i) => ({
    ...c,
    endPage: Math.max(c.startPage, (starts[i + 1]?.startPage ?? doc.numPages + 1) - 1),
  }))
}
