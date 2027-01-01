import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Camera, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import PersonPhoto from '@/components/photo/PersonPhoto'
import PhotoUploadDialog from '@/components/photo/PhotoUploadDialog'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeCampus } from '@/modules/fees/hooks/useFeeCampus'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { photosService, removePhotoService, savePhotoService } from '../services/photos.service'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'

const ALL = 'all'
const LEVELS = [
  ['pre_primary', 'Pre-Primary'], ['primary', 'Primary'], ['middle', 'Middle'], ['secondary', 'Secondary'], ['higher_secondary', 'Higher Secondary'],
]
const trigger = 'h-8 text-sm'

// Profile → Photos: the office adds passport photos class by class (for roll number slips, admit
// cards, DMCs) and for the staff. Click a card to take / upload the photo; the background is made
// white. "One after another" opens the next person without a photo after each save.
export default function PhotosPage() {
  const [params, setParams] = useSearchParams()
  const { campusId, canPick, campuses, pickCampus } = useFeeCampus()
  const tab = params.get('tab') === 'staff' ? 'staff' : 'students'
  const level = params.get('level') ?? ALL
  const classId = params.get('class') ?? ALL
  const sectionId = params.get('section') ?? ALL
  const missingOnly = params.get('missing') === '1'
  const q = params.get('q') ?? ''
  const setParam = (patch) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === undefined || v === '' || v === ALL || v === false) next.delete(k)
      else next.set(k, v === true ? '1' : String(v))
    }
    setParams(next, { replace: true })
  }

  const { activeSession } = useSessionContext() // the sidebar session: whose students are listed
  // The whole campus loads once per tab; level / class / section / search filter it here. (Asking
  // the server per class reloaded the list, and the class menu, which comes with it, emptied
  // for a moment, so the picked class did not stay chosen.)
  const key = campusId ? `${campusId}|photos|${tab}|${activeSession?.id ?? ''}` : null
  const list = useFeeQuery(key, () => photosService(campusId, { kind: tab, sessionId: activeSession?.id }))

  const [selected, setSelected] = useState(null)
  const [chain, setChain] = useState(false)
  const nextRef = useRef(null)

  const classes = list.data?.classes ?? []
  const levels = LEVELS.filter(([v]) => classes.some((c) => c.academicLevel === v))
  const levelClasses = classes.filter((c) => level === ALL || c.academicLevel === level)
  const cls = classes.find((c) => String(c.id) === classId)
  const sections = cls?.sections ?? []
  const levelIds = new Set(levelClasses.map((c) => c.id))

  const needle = q.trim().toLowerCase()
  const all = (list.data?.rows ?? []).filter((r) => (tab === 'staff' || (
    (level === ALL || levelIds.has(r.classGroupId))
    && (classId === ALL || String(r.classGroupId) === classId)
    && (sectionId === ALL || String(r.sectionId) === sectionId)))
    && (!needle || [r.name, r.fatherName, r.code].some((v) => String(v ?? '').toLowerCase().includes(needle))))
  const withPhoto = all.filter((r) => r.photoUrl).length
  const rows = missingOnly ? all.filter((r) => !r.photoUrl) : all
  const percent = all.length ? Math.round((withPhoto / all.length) * 100) : 0

  const save = async (file) => {
    const person = selected
    const r = await savePhotoService(campusId, tab, person.id, file)
    if (r.success) {
      const at = rows.findIndex((x) => x.id === person.id)
      nextRef.current = chain ? [...rows.slice(at + 1), ...rows.slice(0, Math.max(at, 0))].find((x) => !x.photoUrl && x.id !== person.id) ?? null : null
      list.reload()
    }
    return r
  }
  const remove = async () => {
    const r = await removePhotoService(campusId, tab, selected.id)
    if (r.success) { nextRef.current = null; list.reload() }
    return r
  }
  const closeOrNext = (open) => {
    if (open) return
    setSelected(nextRef.current)
    nextRef.current = null
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Photos</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Passport photos for roll number slips, admit cards and DMCs. Click a person to take or upload their photo; the background is made white.
          </p>
        </div>
        {canPick && campuses.length > 0 && (
          <Select value={campusId ? String(campusId) : ''} onValueChange={(v) => pickCampus(v)}>
            <SelectTrigger className="h-8 w-44"><SelectValue>{(v) => campuses.find((c) => String(c.id) === v)?.name ?? 'Campus'}</SelectValue></SelectTrigger>
            <SelectContent>{campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
          </Select>
        )}
      </div>

      <Tabs value={tab} onValueChange={(v) => setParam({ tab: v === 'students' ? null : v, level: null, class: null, section: null, q: null })}>
        <TabsList>
          <TabsTrigger value="students">Students</TabsTrigger>
          <TabsTrigger value="staff">Staff</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-2">
        {tab === 'students' && (
          <>
            <Select value={level} onValueChange={(v) => setParam({ level: v, class: null, section: null })}>
              <SelectTrigger className={`${trigger} w-40`}><SelectValue>{(v) => (v === ALL ? 'All levels' : LEVELS.find(([x]) => x === v)?.[1])}</SelectValue></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All levels</SelectItem>
                {levels.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={classId} onValueChange={(v) => setParam({ class: v, section: null })}>
              <SelectTrigger className={`${trigger} w-36`}>
                <SelectValue>{(v) => (v === ALL ? 'All classes' : <RichText text={classNameText(classes.find((c) => String(c.id) === v)?.name)} ordinal />)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All classes</SelectItem>
                {levelClasses.map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>)}
              </SelectContent>
            </Select>
            {cls && sections.length > 1 && (
              <Select value={sectionId} onValueChange={(v) => setParam({ section: v })}>
                <SelectTrigger className={`${trigger} w-36`}><SelectValue>{(v) => (v === ALL ? 'All sections' : sections.find((s) => String(s.id) === v)?.name)}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All sections</SelectItem>
                  {sections.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </>
        )}
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setParam({ q: e.target.value })}
            placeholder={tab === 'staff' ? 'Name or employee no' : 'Name, father or GR No'}
            className="h-8 w-56 pl-7 text-sm"
          />
        </div>
        <Label className="ml-auto flex cursor-pointer items-center gap-2 text-sm font-normal">
          <Switch checked={missingOnly} onCheckedChange={(v) => setParam({ missing: v })} /> Without photo only
        </Label>
        <Label className="flex cursor-pointer items-center gap-2 text-sm font-normal" title="After saving a photo, open the next person without one">
          <Switch checked={chain} onCheckedChange={setChain} /> One after another
        </Label>
      </div>

      {list.loading ? <Skeleton className="h-72 w-full rounded-2xl" />
        : list.error ? <p className="text-sm text-destructive">{list.error}</p>
          : (
            <>
              <div className="flex items-center gap-3 text-sm">
                <div className="h-2 w-48 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-emerald-500" style={{ width: `${percent}%` }} />
                </div>
                <span><b>{withPhoto}</b> of {all.length} have a photo{all.length ? ` (${percent}%)` : ''}</span>
                {all.length > withPhoto && <span className="text-amber-700 dark:text-amber-400">{all.length - withPhoto} missing</span>}
              </div>
              {!rows.length ? (
                <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
                  {all.length ? 'Everyone here has a photo.' : tab === 'staff' ? 'No staff at this campus.' : 'No students match these filters.'}
                </div>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3">
                  {rows.map((r) => <PersonCard key={r.id} row={r} staff={tab === 'staff'} onOpen={() => setSelected(r)} />)}
                </div>
              )}
            </>
          )}

      <PhotoUploadDialog
        key={selected?.id ?? 'none'}
        open={Boolean(selected)}
        onOpenChange={closeOrNext}
        title={selected?.photoUrl ? 'Change photo' : 'Add photo'}
        name={selected ? `${selected.name}${selected.className ? ` (${classNameText(selected.className)}${selected.sectionName ? ` ${selected.sectionName}` : ''})` : ''}` : ''}
        currentUrl={selected?.photoUrl}
        onSave={save}
        onRemove={remove}
      />
    </div>
  )
}

function PersonCard({ row, staff, onOpen }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'group flex flex-col items-center gap-1.5 rounded-xl border bg-card p-2 text-center transition hover:border-primary hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        row.photoUrl ? 'border-border' : 'border-dashed border-amber-400/80',
      )}
    >
      <span className="relative">
        <PersonPhoto url={row.photoUrl} name={row.name} className="h-28 w-[5.25rem] text-lg ring-1 ring-border" />
        <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/45 text-white opacity-0 transition group-hover:opacity-100">
          <Camera className="size-5" />
        </span>
      </span>
      <span className="line-clamp-2 text-xs font-semibold leading-tight">{row.name}</span>
      {row.fatherName && <span className="line-clamp-1 text-[11px] text-muted-foreground">Father: {row.fatherName}</span>}
      <span className="text-[11px] text-muted-foreground">
        {staff ? (row.code ? `Emp. no ${row.code}` : '') : (
          <>
            {row.className && <RichText text={`${classNameText(row.className)}${row.sectionName ? ` ${row.sectionName}` : ''}`} ordinal />}
            {row.classNo ? ` · No ${row.classNo}` : ''}{row.code ? ` · GR ${row.code}` : ''}
          </>
        )}
      </span>
      {!row.photoUrl && <span className="rounded-full bg-amber-100 px-1.5 text-[10px] font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">No photo</span>}
    </button>
  )
}
