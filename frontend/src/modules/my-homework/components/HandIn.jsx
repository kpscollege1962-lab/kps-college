import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Check, ExternalLink, Upload, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { handInService, takeBackService } from '../services/myHomework.service'
import { ACCEPT, MAX_FILE_MB } from '../utils/homeworkState'

const when = (iso) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

// The hand-in part of one homework: the handed-in file (with when / late / checked), and the
// buttons. Students hand in a photo, PDF or Word file of their work; they may replace it or take
// it back until the teacher has checked it.
export default function HandIn({ item, onChanged }) {
  const input = useRef(null)
  const [progress, setProgress] = useState(null) // null = idle, 0..100 uploading
  const [removing, setRemoving] = useState(false)
  const s = item.submission
  const busy = progress !== null || removing

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      toast.error(`The file is too big: at most ${MAX_FILE_MB} MB. Take a smaller photo or a PDF.`)
      return
    }
    setProgress(0)
    const result = await handInService(item.id, file, setProgress)
    setProgress(null)
    if (!result.success) { toast.error(result.message); return }
    toast.success(s ? 'Your hand-in was replaced' : 'Homework handed in')
    onChanged?.()
  }

  const takeBack = async () => {
    setRemoving(true)
    const result = await takeBackService(item.id)
    setRemoving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success('Hand-in taken back')
    onChanged?.()
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={pick} />
      {s && (
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-muted-foreground">
          <a href={s.fileUrl} target="_blank" rel="noreferrer" className="inline-flex max-w-52 items-center gap-1 truncate text-primary hover:underline">
            <ExternalLink className="size-3 shrink-0" />{s.fileName || 'Your file'}
          </a>
          <span>handed in {when(s.submittedAt)}</span>
          {s.late && <span className="font-medium text-amber-700 dark:text-amber-400">late</span>}
          {s.status === 'done' && (
            <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
              <Check className="size-3" />checked{s.reviewedBy ? ` by ${s.reviewedBy}` : ''}
            </span>
          )}
        </span>
      )}
      {item.canSubmit && (
        <div className="ml-auto flex items-center gap-1">
          {s && (
            <Button type="button" size="xs" variant="ghost" disabled={busy} onClick={takeBack}>
              <Undo2 className="mr-1 size-3.5" />{removing ? 'Taking back…' : 'Take back'}
            </Button>
          )}
          <Button type="button" size="xs" variant={s ? 'outline' : 'default'} disabled={busy} onClick={() => input.current?.click()}>
            <Upload className="mr-1 size-3.5" />
            {progress !== null ? `Uploading ${progress}%` : s ? 'Replace file' : 'Hand in'}
          </Button>
        </div>
      )}
    </div>
  )
}
