import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { USED_FOR } from '../utils/usage'

const CATEGORIES = [
  { value: 'science',  label: 'Science'  },
  { value: 'arts',     label: 'Arts'     },
  { value: 'commerce', label: 'Commerce' },
  { value: 'general',  label: 'General'  },
]

export default function SubjectForm({
  initialData = null,
  parents = [],
  onSubmit,
  onCancel,
  saving = false,
  error = null,
  fieldErrors = {},
}) {
  const [name, setName]               = useState(initialData?.name ?? '')
  const [nameInitials, setNameInitials] = useState(initialData?.name_initials ?? '')
  const [category, setCategory]       = useState(initialData?.category ?? '')
  const [usedFor, setUsedFor]         = useState(initialData?.used_for ?? 'both')
  const [parentId, setParentId]       = useState(initialData?.parent_subject_id ? String(initialData.parent_subject_id) : '')
  // a subject with split papers must stay a timetable subject
  const hasParts = (initialData?.parts ?? []).length > 0
  const parentOptions = parents.filter((p) => p.id !== initialData?.id)
  const parentName = parentOptions.find((p) => String(p.id) === parentId)?.name

  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit({
      name: name.trim(),
      name_initials: nameInitials.trim() || null,
      category,
      used_for: usedFor,
      parent_subject_id: usedFor === 'exam' && parentId ? Number(parentId) : null,
    })
  }

  const selectedLabel = CATEGORIES.find(c => c.value === category)?.label

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>

      <div className="space-y-1.5">
        <Label>
          Subject Name <span className="text-destructive">*</span>
        </Label>
        <Input
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Mathematics, Urdu, Physics"
          required
          disabled={saving}
        />
        {fieldErrors.name && (
          <p className="text-xs text-destructive">{fieldErrors.name}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label>Name Initials</Label>
        <Input
          name="name_initials"
          value={nameInitials}
          onChange={(e) => setNameInitials(e.target.value)}
          placeholder="e.g. MATH, PHY, URD"
          disabled={saving}
        />
        <p className="text-xs text-muted-foreground">
          Short name used in timetable slots. Leave blank to use full name.
        </p>
        {fieldErrors.name_initials && (
          <p className="text-xs text-destructive">{fieldErrors.name_initials}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label>
          Category <span className="text-destructive">*</span>
        </Label>
        <Select value={category} onValueChange={setCategory} disabled={saving}>
          <SelectTrigger className="w-full">
            <span className={cn('flex flex-1 text-left text-sm', !category && 'text-muted-foreground')}>
              {selectedLabel ?? 'Select a category'}
            </span>
          </SelectTrigger>
          <SelectContent>
            {CATEGORIES.map((c) => (
              <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {fieldErrors.category && (
          <p className="text-xs text-destructive">{fieldErrors.category}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label>Used for</Label>
        <div className="grid gap-1.5">
          {USED_FOR.map((u) => {
            const on = usedFor === u.value
            const blocked = hasParts && u.value === 'exam'
            return (
              <button key={u.value} type="button" aria-pressed={on} disabled={saving || blocked}
                onClick={() => setUsedFor(u.value)}
                className={cn('rounded-xl border px-3 py-2 text-left transition-colors disabled:opacity-50',
                  on ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted')}>
                <span className="block text-sm font-medium">{u.label}</span>
                <span className="block text-xs text-muted-foreground">
                  {blocked ? 'It has papers split from it, so it stays in the timetable' : u.hint}
                </span>
              </button>
            )
          })}
        </div>
        {fieldErrors.used_for && <p className="text-xs text-destructive">{fieldErrors.used_for}</p>}
      </div>

      {usedFor === 'exam' && (
        <div className="space-y-1.5">
          <Label>Marks entered by</Label>
          <Select value={parentId || '__office__'} onValueChange={(v) => setParentId(v === '__office__' ? '' : v)} disabled={saving}>
            <SelectTrigger className="w-full">
              <span className="flex flex-1 text-left text-sm">
                {parentName ? `The ${parentName} teacher (split from ${parentName})` : 'The exam office (not split from a subject)'}
              </span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__office__">The exam office (not split from a subject)</SelectItem>
              {parentOptions.map((p) => (
                <SelectItem key={p.id} value={String(p.id)}>The {p.name} teacher (split from {p.name})</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Split from a subject: in each class the teacher of that subject enters these marks. Otherwise the exam office / exam controller does (General Viva…).
          </p>
        </div>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="flex items-center gap-2 pt-1">
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : initialData ? 'Save Changes' : 'Create Subject'}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
      </div>

    </form>
  )
}
