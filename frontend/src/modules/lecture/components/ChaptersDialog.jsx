import { useState } from 'react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { saveChaptersService } from '../services/lecture.service'
import { fromRows, rowProblems, toRows } from '../utils/chapterRows'
import ChaptersEditor from './ChaptersEditor'

// Split an uploaded course PDF into chapters (or change / remove them).
export default function ChaptersDialog({ open, onOpenChange, campusId, material, pageCount, doc, bookChapters, onSaved }) {
  const [rows, setRows] = useState(() => toRows(material?.chapters ?? []))
  const [rowsFor, setRowsFor] = useState({ open, material })
  if (rowsFor.open !== open || rowsFor.material !== material) {
    setRowsFor({ open, material })
    if (open) setRows(toRows(material?.chapters ?? []))
  }
  const [saving, setSaving] = useState(false)
  const problems = rowProblems(rows, pageCount)

  const save = async () => {
    setSaving(true)
    const r = await saveChaptersService(campusId, material.id, { chapters: fromRows(rows) })
    setSaving(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(rows.length ? 'Chapters saved' : 'Chapters removed: the file is one piece')
    onSaved?.(r.data)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Chapters of “{material?.title}”</DialogTitle>
          <DialogDescription>
            Each chapter is a range of pages of the PDF{pageCount ? ` (${pageCount} pages)` : ''}. Chapters may share a page. Link a chapter to the
            subject&apos;s book chapter (course articulation) to keep the two in step.
          </DialogDescription>
        </DialogHeader>
        <ChaptersEditor rows={rows} onChange={setRows} pageCount={pageCount} doc={doc} bookChapters={bookChapters} />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={saving || Object.keys(problems).length > 0} onClick={save}>{saving ? 'Saving…' : 'Save chapters'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
