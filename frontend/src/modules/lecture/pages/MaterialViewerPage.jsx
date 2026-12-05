import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ArrowLeft, Download, EyeOff, ListTree, NotebookPen, Pencil, Presentation, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { assetUrl } from '@/lib/assetUrl'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeCampus } from '@/modules/fees/hooks/useFeeCampus'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import PdfReader from '../components/PdfReader'
import ChaptersDialog from '../components/ChaptersDialog'
import MaterialDialog from '../components/MaterialDialog'
import LectureLogDialog from '../components/LectureLogDialog'
import { usePdfDoc } from '../hooks/usePdfDoc'
import { materialService, optionsService, openBoardService, deleteMaterialService } from '../services/lecture.service'
import { chapterOfPage, fileSize, shortDate, withCampus } from '../utils/lectureFormat'

// Lecture → Course content → one file: read it, split it into chapters, present it on the
// whiteboard, record a lecture, edit / delete (owner teacher or office).
export default function MaterialViewerPage() {
  const { materialId } = useParams()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { campusId, canPick } = useFeeCampus()
  const q = useFeeQuery(campusId ? `${campusId}|material|${materialId}` : null, () => materialService(campusId, materialId))
  const opts = useFeeQuery(campusId ? `${campusId}|lecture-options` : null, () => optionsService(campusId))
  const material = q.data?.material ?? null
  const pdf = usePdfDoc(material?.file.url ?? null)
  const [page, setPage] = useState(Number(params.get('page')) || 1)
  const [dialog, setDialog] = useState(null) // chapters | edit | log | delete
  const [busy, setBusy] = useState(false)

  const back = withCampus('/portal/course-content', campusId, canPick)
  if (!campusId || q.loading) return <Skeleton className="h-[75vh] w-full rounded-2xl" />
  if (q.error || !material) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-destructive">{q.error ?? 'Not found'}</p>
        <Button variant="outline" nativeButton={false} render={<Link to={back} />}><ArrowLeft className="size-4" /> Course content</Button>
      </div>
    )
  }

  const canTeach = Boolean(opts.data?.canTeach) && (opts.data?.canManage || opts.data?.classes?.some((c) => c.id === material.classGroup.id && c.subjects.some((s) => s.id === material.subject.id && s.mine)))
  const chapter = chapterOfPage(material.chapters, page)

  const present = async () => {
    setBusy(true)
    const r = await openBoardService(campusId, { materialId: material.id })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    navigate(withCampus(`/portal/lecture/board/${r.data.id}`, campusId, canPick, { page }))
  }

  const remove = async () => {
    setBusy(true)
    const r = await deleteMaterialService(campusId, material.id)
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Deleted. The office can restore it from "Recently deleted".')
    navigate(back)
  }

  return (
    <div className="flex h-[calc(100vh-7rem)] min-h-[480px] flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          <Button size="icon-sm" variant="ghost" nativeButton={false} render={<Link to={back} />} title="Course content"><ArrowLeft className="size-4" /></Button>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold tracking-tight">{material.title}</h1>
            <p className="text-sm text-muted-foreground">
              <RichText text={classNameText(material.classGroup.name)} ordinal /> · {material.subject.name}
              {' · '}{material.teacher ? material.teacher.name : 'Office upload'}
              {' · '}{material.pageCount ? `${material.pageCount} pages` : ''}{material.file.size ? ` · ${fileSize(material.file.size)}` : ''}
              {' · '}uploaded {shortDate(material.createdAt)}
              {!material.visibleToStudents && <span className="ml-2 inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-300"><EyeOff className="size-3" /> hidden from students</span>}
            </p>
            {material.description && <p className="mt-1 max-w-3xl text-sm">{material.description}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canTeach && <Button disabled={busy} onClick={present}><Presentation className="size-4" /> Present on whiteboard</Button>}
          {canTeach && <Button variant="outline" onClick={() => setDialog('log')}><NotebookPen className="size-4" /> Record lecture</Button>}
          {material.canEdit && <Button variant="outline" onClick={() => setDialog('chapters')}><ListTree className="size-4" /> Chapters</Button>}
          {material.canEdit && <Button variant="outline" onClick={() => setDialog('edit')}><Pencil className="size-4" /> Edit</Button>}
          <Button variant="outline" nativeButton={false} render={<a href={assetUrl(material.file.url)} download={material.file.name || `${material.title}.pdf`} />}><Download className="size-4" /> Download</Button>
          {material.canEdit && <Button variant="ghost" className="text-destructive" onClick={() => setDialog('delete')}><Trash2 className="size-4" /></Button>}
        </div>
      </div>

      {pdf.error
        ? <p className="rounded-xl border border-destructive/40 p-4 text-sm text-destructive">{pdf.error}</p>
        : <PdfReader key={material.file.url} doc={pdf.doc} chapters={material.chapters} startPage={page} onPage={setPage} className="flex-1" />}

      <ChaptersDialog
        open={dialog === 'chapters'}
        onOpenChange={(o) => !o && setDialog(null)}
        campusId={campusId}
        material={material}
        pageCount={pdf.numPages || material.pageCount}
        doc={pdf.doc}
        bookChapters={q.data?.bookChapters ?? []}
        onSaved={(data) => q.setData(data)}
      />
      <MaterialDialog
        open={dialog === 'edit'}
        onOpenChange={(o) => !o && setDialog(null)}
        campusId={campusId}
        options={opts.data}
        material={material}
        onDone={() => q.reload()}
      />
      {dialog === 'log' && (
        <LectureLogDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          campusId={campusId}
          options={opts.data}
          initial={{
            classGroupId: material.classGroup.id, subjectId: material.subject.id, materialId: material.id,
            chapterId: chapter?.id, pages: chapter ? `${chapter.startPage}-${chapter.endPage}` : String(page),
          }}
        />
      )}
      <AlertDialog open={dialog === 'delete'} onOpenChange={(o) => !o && !busy && setDialog(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{material.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Students and teachers no longer see it, and its whiteboard writing is hidden. The office can restore it from &ldquo;Recently deleted&rdquo;.
              Lecture records keep their entries.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Back</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={remove}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
