import { useState } from 'react'
import { ArrowLeft, ArrowLeftRight, BookOpen, FileText, Loader2, PenLine, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import PdfReader from './PdfReader'
import { usePdfDoc } from '../hooks/usePdfDoc'
import { materialService, materialsService } from '../services/lecture.service'
import { pagesText } from '../utils/lectureFormat'

// The class + subject pairs the person may open content for (teacher: own; office: all).
const pairsOf = (options) => {
  const all = (options?.classes ?? []).flatMap((c) => c.subjects.map((s) => ({
    key: `${c.id}-${s.id}`, classGroupId: c.id, className: c.name, subjectId: s.id, subjectName: s.name, mine: s.mine,
  })))
  const own = options?.canManage || options?.canReadAll ? all : all.filter((p) => p.mine)
  return own.length ? own : all
}

// Whiteboard → "Course content" beside the board: choose a course file (class + subject → file →
// chapter) and read it while writing on the board. The board stays the place to write;
// "Write on this page" opens the shown page on the file's own board (writing on the book itself).
//
// materialId (null = file list), startPage, onChoose(materialId|null, page), onPage(info),
// onWriteOnPage(materialId, page), onClose(), side ('left'|'right'), onSwapSide()
export default function SideContentPanel({
  campusId, options, defaultClassGroupId, defaultSubjectId, materialId, startPage = 1,
  onChoose, onPage, onWriteOnPage, onClose, side, onSwapSide,
}) {
  const pairs = pairsOf(options)
  const preferred = pairs.find((p) => p.classGroupId === defaultClassGroupId && p.subjectId === defaultSubjectId)
    ?? pairs.find((p) => p.mine) ?? pairs[0]
  const [pick, setPick] = useState(null)
  const key = pick ?? preferred?.key ?? ''
  const pair = pairs.find((p) => p.key === key)

  const list = useFeeQuery(!materialId && pair ? `${campusId}|side-mats|${pair.key}` : null,
    () => materialsService(campusId, { classGroupId: pair.classGroupId, subjectId: pair.subjectId }))
  const one = useFeeQuery(materialId ? `${campusId}|material|${materialId}` : null, () => materialService(campusId, materialId))
  const material = one.data?.material ?? null
  const pdf = usePdfDoc(material?.file.url ?? null)
  const [page, setPage] = useState(startPage)

  const showPage = (n) => {
    setPage(n)
    onPage?.({ material, page: n })
  }

  return (
    <div data-side-panel className="flex h-full min-h-0 flex-col bg-background text-foreground select-text">
      {/* header */}
      <div className="flex items-center gap-1.5 border-b border-border px-2 py-1.5">
        {materialId ? (
          <>
            <Button size="icon-sm" variant="ghost" title="Other course files" onClick={() => onChoose(null)}><ArrowLeft className="size-4" /></Button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{material?.title ?? 'Course file'}</p>
              {material && (
                <p className="truncate text-[11px] text-muted-foreground">
                  <RichText text={classNameText(material.classGroup.name)} ordinal /> · {material.subject.name}
                </p>
              )}
            </div>
            {material && (
              <Button size="sm" variant="outline" className="h-7 px-2 text-xs" title="Open this page of the book on the board to write on it" onClick={() => onWriteOnPage(material.id, page)}>
                <PenLine className="size-3.5" /> Write on this page
              </Button>
            )}
          </>
        ) : (
          <p className="flex flex-1 items-center gap-1.5 text-sm font-semibold"><BookOpen className="size-4 text-primary" /> Course content</p>
        )}
        <Button size="icon-sm" variant="ghost" title={side === 'right' ? 'Move to the left' : 'Move to the right'} onClick={onSwapSide}><ArrowLeftRight className="size-4" /></Button>
        <Button size="icon-sm" variant="ghost" title="Close course content" onClick={onClose}><X className="size-4" /></Button>
      </div>

      {/* body */}
      {materialId ? (
        one.loading ? <Center><Loader2 className="size-5 animate-spin" /> Opening…</Center>
          : one.error ? <Center className="text-destructive">{one.error}</Center>
            : pdf.error ? <Center className="text-destructive">{pdf.error}</Center>
              : (
                <PdfReader
                  key={materialId}
                  compact
                  doc={pdf.doc}
                  chapters={material?.chapters ?? []}
                  startPage={startPage}
                  onPage={showPage}
                  className="min-h-0 flex-1 rounded-none border-0"
                />
              )
      ) : (
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          {!pairs.length ? (
            <p className="text-sm text-muted-foreground">No class and subject to show. Course content comes from the classes you teach in the timetable.</p>
          ) : (
            <>
              <Select value={key} onValueChange={setPick}>
                <SelectTrigger className="h-8 w-full">
                  <SelectValue>{(v) => { const p = pairs.find((x) => x.key === v); return p ? <span className="truncate"><RichText text={classNameText(p.className)} ordinal /> · {p.subjectName}</span> : 'Class and subject' }}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {pairs.map((p) => <SelectItem key={p.key} value={p.key}><RichText text={classNameText(p.className)} ordinal /> · {p.subjectName}</SelectItem>)}
                </SelectContent>
              </Select>
              {list.loading ? <Center><Loader2 className="size-5 animate-spin" /></Center>
                : list.error ? <p className="text-sm text-destructive">{list.error}</p>
                  : !list.data?.materials?.length ? (
                    <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
                      No course file for this class and subject yet. Upload one in Lecture → Course content.
                    </p>
                  ) : list.data.materials.map((m) => (
                    <div key={m.id} className="rounded-xl border border-border p-2.5">
                      <button type="button" className="flex w-full items-center gap-2 text-left" onClick={() => onChoose(m.id, 1)}>
                        <FileText className="size-5 shrink-0 text-red-600" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold hover:underline">{m.title}</span>
                          <span className="text-[11px] text-muted-foreground">{m.pageCount ? `${m.pageCount} pages` : ''}{m.chapters?.length ? ` · ${m.chapters.length} chapters` : ''}</span>
                        </span>
                      </button>
                      {m.chapters?.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {m.chapters.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => onChoose(m.id, c.startPage)}
                              className="rounded-md border border-border px-1.5 py-0.5 text-left text-[11px] hover:border-primary hover:bg-primary/5"
                              title={`Open chapter ${c.number} (${pagesText(c.startPage, c.endPage)})`}
                            >
                              {c.number}. {c.title}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
            </>
          )}
        </div>
      )}
    </div>
  )
}

function Center({ children, className = '' }) {
  return <div className={`flex flex-1 items-center justify-center gap-2 p-6 text-sm text-muted-foreground ${className}`}>{children}</div>
}
