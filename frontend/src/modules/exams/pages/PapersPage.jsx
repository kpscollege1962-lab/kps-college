import { useMemo, useRef, useState } from 'react'
import { useNavigate, useOutletContext, useParams } from 'react-router'
import { toast } from 'sonner'
import { Camera, Check, ExternalLink, FileText, Share2, Trash2, Upload } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { paperFilesService, uploadPaperFileService, updatePaperFileService, deletePaperFileService } from '../services/exams.service'
import { FILE_KINDS, fileKindLabel, shortDate } from '../utils/examFormat'
import { Empty } from '../components/Bits'
import DocumentScanner from '@/components/scan/DocumentScanner'
import { fileSize, hasLiveCamera } from '@/lib/docScan'

const KIND_TONE = {
  question: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  answer_key: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300',
  model: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
}

// Examination → Papers: question papers, answer keys and model papers per paper (Cloudinary).
// Teachers upload for the subjects they teach; the exam office approves question papers and
// shares model papers (and, after the paper, question papers / keys) with the class's students.
// /portal/exams/papers/:kind? (question | answer_key | model)
export default function PapersPage() {
  const { campusId, exam, query } = useOutletContext()
  const { kind: kindParam } = useParams()
  const navigate = useNavigate()
  const kind = FILE_KINDS.some((k) => k.value === kindParam) ? kindParam : null
  const q = useFeeQuery(exam ? `${campusId}|files|${exam.id}` : null, () => paperFilesService(campusId, exam.id, {}))
  const [uploadFor, setUploadFor] = useState(null)
  const papers = useMemo(() => q.data?.papers ?? [], [q.data])
  const canManage = q.data?.canManage
  const groups = useMemo(() => {
    const m = new Map()
    for (const p of papers) {
      if (!m.has(p.classGroupId)) m.set(p.classGroupId, { id: p.classGroupId, name: p.className, papers: [] })
      m.get(p.classGroupId).papers.push(p)
    }
    return [...m.values()]
  }, [papers])
  if (!exam) return null

  const act = async (fn, msg) => {
    const result = await fn()
    if (!result.success) { toast.error(result.message); return }
    toast.success(msg)
    q.reload()
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1">
        {[{ value: null, plural: 'All papers' }, ...FILE_KINDS].map((k) => (
          <Button key={k.value ?? 'all'} type="button" size="sm" variant={kind === k.value ? 'default' : 'outline'}
            onClick={() => navigate(`/portal/exams/papers${k.value ? `/${k.value}` : ''}${query()}`)}>
            {k.plural}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {canManage
          ? 'Question papers uploaded by teachers wait for your approval. Students only see what you share with them.'
          : 'Upload the papers of the subjects you teach. The exam office approves question papers; students never see a question paper before the exam.'}
      </p>

      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !papers.length && <Empty>{canManage ? 'No papers in the date sheet yet.' : 'You teach none of the subjects in this exam\'s date sheet.'}</Empty>}

      <div className="space-y-3">
        {groups.map((g) => (
          <div key={g.id} className="overflow-hidden rounded-2xl border border-border bg-card">
            <p className="border-b border-border px-4 py-2 font-semibold"><RichText text={classNameText(g.name)} ordinal /> class</p>
            <div className="divide-y divide-border">
              {g.papers.map((p) => {
                const files = p.files.filter((f) => !kind || f.kind === kind)
                return (
                  <div key={p.id} className="space-y-1.5 px-4 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{p.subject}</p>
                      <span className="text-xs text-muted-foreground">{shortDate(p.date)}</span>
                      <Button type="button" size="xs" variant="outline" className="ml-auto" onClick={() => setUploadFor(p)}>
                        <Upload className="mr-1 size-3.5" />Upload
                      </Button>
                    </div>
                    {files.length === 0 ? (
                      <p className="text-xs text-muted-foreground">{kind ? `No ${fileKindLabel(kind).toLowerCase()} yet.` : 'Nothing uploaded yet.'}</p>
                    ) : files.map((f) => (
                      <div key={f.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 text-sm">
                        <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', KIND_TONE[f.kind])}>{fileKindLabel(f.kind)}</span>
                        <a href={f.fileUrl} target="_blank" rel="noreferrer" className="inline-flex max-w-64 items-center gap-1 truncate text-primary hover:underline">
                          <ExternalLink className="size-3 shrink-0" />{f.fileName || 'Open file'}
                        </a>
                        {f.note && <span className="text-xs text-muted-foreground">· {f.note}</span>}
                        <span className="text-xs text-muted-foreground">· {f.uploadedBy ?? '—'}</span>
                        {f.kind === 'question' && (
                          <span className={cn('text-xs font-medium', f.status === 'approved' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400')}>
                            {f.status === 'approved' ? 'Approved' : 'Waiting for approval'}
                          </span>
                        )}
                        {f.sharedWithStudents && <span className="text-xs font-medium text-sky-700 dark:text-sky-400">Shared with students</span>}
                        <div className="ml-auto flex gap-1">
                          {canManage && f.kind === 'question' && (
                            <Button type="button" size="xs" variant="ghost"
                              onClick={() => act(() => updatePaperFileService(campusId, exam.id, f.id, { approve: f.status !== 'approved' }), f.status === 'approved' ? 'Approval taken back' : 'Question paper approved')}>
                              <Check className="mr-1 size-3.5" />{f.status === 'approved' ? 'Unapprove' : 'Approve'}
                            </Button>
                          )}
                          {canManage && (
                            <Button type="button" size="xs" variant="ghost"
                              onClick={() => act(() => updatePaperFileService(campusId, exam.id, f.id, { sharedWithStudents: !f.sharedWithStudents }), f.sharedWithStudents ? 'No longer shared' : 'Shared with the class\'s students')}>
                              <Share2 className="mr-1 size-3.5" />{f.sharedWithStudents ? 'Unshare' : 'Share with students'}
                            </Button>
                          )}
                          <Button type="button" size="icon-sm" variant="ghost" title="Delete"
                            onClick={() => act(() => deletePaperFileService(campusId, exam.id, f.id), 'File deleted')}>
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      <UploadDialog paper={uploadFor} defaultKind={kind ?? 'question'} campusId={campusId} examId={exam.id}
        onClose={() => setUploadFor(null)} onDone={q.reload} />
    </div>
  )
}

function UploadDialog({ paper, defaultKind, campusId, examId, onClose, onDone }) {
  const input = useRef(null)
  const camera = useRef(null)
  const [kind, setKind] = useState(defaultKind)
  const [note, setNote] = useState('')
  const [file, setFile] = useState(null)
  // photos go through the scanner: { key, files, open, pages }
  const [scan, setScan] = useState(null)
  const [saving, setSaving] = useState(false)
  const [openFor, setOpenFor] = useState(null)
  if (paper && openFor !== paper.id) { setOpenFor(paper.id); setKind(defaultKind); setNote(''); setFile(null); setScan(null) }
  if (!paper && openFor !== null) setOpenFor(null)
  if (!paper) return null

  const startScan = (files, camera = false) => { setFile(null); setScan({ key: Date.now(), files, camera, open: true, pages: 0 }) }
  // the document camera inside the page when the browser allows it, else the phone's camera app
  const scanWithCamera = () => (hasLiveCamera() ? startScan([], true) : camera.current?.click())
  const picked = (e) => {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    if (!files.length) return
    const photos = files.filter((f) => f.type.startsWith('image/'))
    if (photos.length) {
      if (photos.length < files.length) toast.message('Only the photos are scanned; choose a PDF / Word file on its own')
      startScan(photos)
      return
    }
    if (files.length > 1) toast.message('One PDF / Word file at a time: the first one is used')
    setScan(null)
    setFile(files[0])
  }
  const baseName = `${paper.subject} ${fileKindLabel(kind)}`.replace(/[^\w-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'scan'

  const submit = async () => {
    if (!file) return
    if (file.size > 10 * 1024 * 1024) { toast.error('The file is too big: at most 10 MB'); return }
    setSaving(true)
    const fd = new FormData()
    fd.append('kind', kind)
    if (note.trim()) fd.append('note', note.trim())
    fd.append('file', file)
    const result = await uploadPaperFileService(campusId, examId, paper.id, fd)
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success('Uploaded')
    onClose()
    onDone()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Upload · {paper.subject}</DialogTitle>
          <DialogDescription><RichText text={classNameText(paper.className)} ordinal /> class · PDF, Word or photos, up to 10 MB.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>What is it?</Label>
            <Select value={kind} onValueChange={setKind}>
              <SelectTrigger className="w-full"><SelectValue>{(v) => fileKindLabel(v)}</SelectValue></SelectTrigger>
              <SelectContent>{FILE_KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>File</Label>
            <input ref={camera} type="file" className="hidden" accept="image/*" capture="environment" onChange={picked} />
            <input ref={input} type="file" className="hidden" multiple accept="application/pdf,.doc,.docx,image/*" onChange={picked} />
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" onClick={scanWithCamera}><Camera className="mr-1.5 size-3.5" />Scan with camera</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => input.current?.click()}>Choose file or photos</Button>
            </div>
            {file ? (
              <div className="flex items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 text-sm">
                <FileText className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">{file.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{scan?.pages ? `${scan.pages} page${scan.pages === 1 ? '' : 's'} · ` : ''}{fileSize(file.size)}</span>
                {scan && <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={() => setScan((x) => ({ ...x, open: true }))}>Edit pages</Button>}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Take a photo of each page: it is scanned at once (straightened, cleaned, compressed). Check and edit the pages, then upload them as one PDF.</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pf-note">Note (optional)</Label>
            <Input id="pf-note" value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Set A" />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="button" disabled={saving || !file} onClick={submit}>{saving ? 'Uploading…' : 'Upload'}</Button>
        </DialogFooter>
        {scan && (
          <DocumentScanner key={scan.key} open={scan.open} initialFiles={scan.files} startCamera={scan.camera} name={baseName}
            maxBytes={9.5 * 1024 * 1024}
            onClose={() => setScan((x) => (file ? { ...x, open: false } : null))}
            onDone={(f, pages) => { setFile(f); setScan((x) => ({ ...x, open: false, pages })) }} />
        )}
      </DialogContent>
    </Dialog>
  )
}
