import { useState } from 'react'
import { toast } from 'sonner'
import { BookMarked, ListOrdered, Plus, Scissors, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { outlineChapters } from '../lib/pdf'
import { rowKey, rowProblems, toRows } from '../utils/chapterRows'

const NONE = 'none'

// Split a course PDF into chapters (page ranges). Optional: a file can stay whole.
// rows / onChange: the editable rows (toRows / fromRows). doc = the open PDF (for its bookmarks).
// bookChapters = the subject's chapters from course articulation (to link / take titles from).
export default function ChaptersEditor({ rows, onChange, pageCount, doc, bookChapters = [] }) {
  const [every, setEvery] = useState('')
  const problems = rowProblems(rows, pageCount)
  const set = (key, patch) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const sorted = [...rows].sort((a, b) => (Number(a.startPage) || 1e9) - (Number(b.startPage) || 1e9))

  const add = () => {
    const last = Math.max(0, ...rows.map((r) => Number(r.endPage) || 0))
    const start = Math.min(last + 1, pageCount || last + 1)
    onChange([...rows, { key: rowKey(), title: '', startPage: String(start), endPage: String(pageCount ? Math.max(start, pageCount) : start), courseChapterId: null }])
  }

  const fromBookmarks = async () => {
    if (!doc) return
    const found = await outlineChapters(doc)
    if (!found.length) { toast.error('This PDF has no bookmarks (table of contents links). Add the chapters by hand.'); return }
    onChange(toRows(found))
    toast.success(`${found.length} chapter(s) taken from the PDF's bookmarks: check the titles and pages`)
  }

  const splitEvery = () => {
    const n = Number(every)
    if (!pageCount || !Number.isInteger(n) || n < 1) return
    const out = []
    for (let start = 1, i = 1; start <= pageCount; start += n, i += 1) {
      out.push({ title: `Part ${i}`, startPage: start, endPage: Math.min(pageCount, start + n - 1) })
    }
    if (out.length > 300) { toast.error('That makes too many parts'); return }
    onChange(toRows(out))
  }

  const fromBook = () => {
    if (!bookChapters.length) return
    const have = new Set(rows.map((r) => r.courseChapterId).filter(Boolean))
    const extra = bookChapters.filter((c) => !have.has(c.id)).map((c) => ({
      key: rowKey(), title: c.title, startPage: '', endPage: '', courseChapterId: c.id,
    }))
    onChange([...rows, ...extra])
    toast.success('Chapter titles added: type each chapter\'s first and last page')
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {doc && <Button type="button" size="sm" variant="outline" onClick={fromBookmarks}><BookMarked className="size-4" /> From the PDF&apos;s bookmarks</Button>}
        {bookChapters.length > 0 && <Button type="button" size="sm" variant="outline" onClick={fromBook}><ListOrdered className="size-4" /> Book chapter titles</Button>}
        {pageCount > 1 && (
          <span className="flex items-center gap-1">
            <Input className="h-8 w-16" type="number" min="1" placeholder="10" value={every} onChange={(e) => setEvery(e.target.value)} />
            <Button type="button" size="sm" variant="outline" disabled={!(Number(every) >= 1)} onClick={splitEvery}><Scissors className="size-4" /> Every N pages</Button>
          </span>
        )}
        {rows.length > 0 && <Button type="button" size="sm" variant="ghost" className="text-muted-foreground" onClick={() => onChange([])}>Remove all</Button>}
      </div>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
          No chapters: the file is shown as one piece. Add chapters to jump straight to them on the whiteboard and in the lecture record.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                <th className="w-8 px-2 py-1.5 font-medium">#</th>
                <th className="px-2 py-1.5 font-medium">Chapter title</th>
                <th className="w-20 px-2 py-1.5 font-medium">From page</th>
                <th className="w-20 px-2 py-1.5 font-medium">To page</th>
                {bookChapters.length > 0 && <th className="w-44 px-2 py-1.5 font-medium">Book chapter</th>}
                <th className="w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sorted.map((r, i) => (
                <tr key={r.key} className="align-top">
                  <td className="px-2 py-1.5 text-xs text-muted-foreground">{i + 1}</td>
                  <td className="px-2 py-1">
                    <Input className="h-8" value={r.title} maxLength={200} placeholder="e.g. Cell structure" onChange={(e) => set(r.key, { title: e.target.value })} />
                    {problems[r.key] && <p className="mt-0.5 text-[11px] text-destructive">{problems[r.key]}</p>}
                  </td>
                  <td className="px-2 py-1"><Input className="h-8" type="number" min="1" max={pageCount || undefined} value={r.startPage} onChange={(e) => set(r.key, { startPage: e.target.value })} /></td>
                  <td className="px-2 py-1"><Input className="h-8" type="number" min="1" max={pageCount || undefined} value={r.endPage} onChange={(e) => set(r.key, { endPage: e.target.value })} /></td>
                  {bookChapters.length > 0 && (
                    <td className="px-2 py-1">
                      <Select value={r.courseChapterId ? String(r.courseChapterId) : NONE} onValueChange={(v) => set(r.key, { courseChapterId: v === NONE ? null : Number(v) })}>
                        <SelectTrigger className="h-8 w-full text-xs"><SelectValue>{(v) => (v === NONE ? '—' : (() => { const c = bookChapters.find((x) => String(x.id) === v); return c ? `${c.number}. ${c.title}` : '—' })())}</SelectValue></SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NONE}>—</SelectItem>
                          {bookChapters.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.number}. {c.title}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </td>
                  )}
                  <td className="px-1 py-1">
                    <Button type="button" size="icon-sm" variant="ghost" title="Remove" onClick={() => onChange(rows.filter((x) => x.key !== r.key))}><X className="size-4" /></Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Button type="button" size="sm" variant="outline" onClick={add}><Plus className="size-4" /> Add chapter</Button>
    </div>
  )
}
