import { useState } from 'react'
import { Camera } from 'lucide-react'
import { cn } from '@/lib/utils'
import PersonPhoto from './PersonPhoto'
import PhotoUploadDialog from './PhotoUploadDialog'

// The big photo at the top of a profile. Click (when allowed) to change / remove it.
// onSave(file) / onRemove() return { success, message }; onChanged() reloads the person.
export default function ProfilePhoto({ url, name, canEdit, onSave, onRemove, onChanged, className }) {
  const [open, setOpen] = useState(false)
  const done = (fn) => async (...args) => {
    const r = await fn(...args)
    if (r?.success) onChanged?.()
    return r
  }
  if (!canEdit) return <PersonPhoto url={url} name={name} className={cn('h-16 w-12 text-sm', className)} />
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={url ? 'Change photo' : 'Add photo'}
        className="group relative shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <PersonPhoto url={url} name={name} className={cn('h-16 w-12 text-sm ring-1 ring-border', className)} />
        <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/45 text-white opacity-0 transition group-hover:opacity-100">
          <Camera className="size-4" />
        </span>
        {!url && <span className="absolute -bottom-1 -right-1 rounded-full bg-primary p-0.5 text-primary-foreground"><Camera className="size-3" /></span>}
      </button>
      <PhotoUploadDialog
        open={open}
        onOpenChange={setOpen}
        title={url ? 'Change photo' : 'Add photo'}
        name={name}
        currentUrl={url}
        onSave={done(onSave)}
        onRemove={onRemove ? done(onRemove) : undefined}
      />
    </>
  )
}
