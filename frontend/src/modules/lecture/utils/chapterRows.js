// Editable chapter rows of the chapters editor (strings while typing).
let seq = 0
export const rowKey = () => `r${(seq += 1)}`

export const toRows = (chapters = []) => chapters.map((c) => ({
  key: rowKey(), title: c.title ?? '', startPage: String(c.startPage ?? ''), endPage: String(c.endPage ?? ''), courseChapterId: c.courseChapterId ?? null,
}))

export const fromRows = (rows) => rows.map((r) => ({
  title: r.title.trim(), startPage: Number(r.startPage), endPage: Number(r.endPage), courseChapterId: r.courseChapterId || null,
}))

// Problems of the rows: { [key]: message } (empty = fine)
export const rowProblems = (rows, pageCount) => {
  const out = {}
  for (const r of rows) {
    const a = Number(r.startPage)
    const b = Number(r.endPage)
    if (!r.title.trim()) out[r.key] = 'Enter a title'
    else if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < 1) out[r.key] = 'Pages must be whole numbers from 1'
    else if (b < a) out[r.key] = 'The last page is before the first page'
    else if (pageCount && b > pageCount) out[r.key] = `The file has only ${pageCount} pages`
  }
  return out
}
