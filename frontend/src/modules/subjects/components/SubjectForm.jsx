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
  onSubmit,
  onCancel,
  saving = false,
  error = null,
  fieldErrors = {},
}) {
  const [name, setName]               = useState(initialData?.name ?? '')
  const [nameInitials, setNameInitials] = useState(initialData?.name_initials ?? '')
  const [category, setCategory]       = useState(initialData?.category ?? '')
  const [usedFor, setUsedFor]         = useState(initialData?.used_for === 'timetable' ? 'timetable' : 'both')

  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit({
      name: name.trim(),
      name_initials: nameInitials.trim() || null,
      category,
      used_for: usedFor,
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
            return (
              <button key={u.value} type="button" aria-pressed={on} disabled={saving}
                onClick={() => setUsedFor(u.value)}
                className={cn('rounded-xl border px-3 py-2 text-left transition-colors disabled:opacity-50',
                  on ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted')}>
                <span className="block text-sm font-medium">{u.label}</span>
                <span className="block text-xs text-muted-foreground">{u.hint}</span>
              </button>
            )
          })}
        </div>
        {fieldErrors.used_for && <p className="text-xs text-destructive">{fieldErrors.used_for}</p>}
      </div>

      <p className="text-xs text-muted-foreground">
        A subject examined in several papers (English Grammar, English Oral…)? Add each paper on Examination →
        Date sheet → Add exam subject, with “Paper of” this subject: its teacher then enters the marks.
      </p>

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
