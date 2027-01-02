import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { REGISTER_LEVELS, REGISTER_LEVEL_LABELS } from '../constants/registerLevels'

const LEVEL_LABELS = {
  pre_primary: 'Pre-Primary', primary: 'Primary', middle: 'Middle', secondary: 'Secondary', higher_secondary: 'Higher Secondary',
}

const trigger = 'h-7 text-sm'

// Students' profile filters. "Students of 2026" (default): level → class → section of the session
// picked in the sidebar. "Registers": the admission register (Primary, Middle, ...).
// f = { view, level, classId, sectionId, register }
export default function StudentsFilters({ f, onChange, classes = [], classesAvailable = true, sessionName }) {
  const levelClasses = classes.filter((c) => !f.level || c.academic_level === f.level)
  const cls = classes.find((c) => String(c.id) === f.classId)
  const sections = cls?.sections ?? []
  const sessionText = sessionName ? `Students of ${sessionName}` : 'Current students'
  return (
    <>
      <Select value={f.view} onValueChange={(v) => onChange({ view: v, level: '', classId: '', sectionId: '', register: '' })}>
        <SelectTrigger className={`${trigger} w-40`}><SelectValue>{(v) => (v === 'register' ? 'Registers' : sessionText)}</SelectValue></SelectTrigger>
        <SelectContent>
          <SelectItem value="current">{sessionText}</SelectItem>
          <SelectItem value="register">Registers</SelectItem>
        </SelectContent>
      </Select>

      {f.view === 'current' ? (
        <>
          <Select value={f.level || 'all'} onValueChange={(v) => onChange({ level: v === 'all' ? '' : v, classId: '', sectionId: '' })}>
            <SelectTrigger className={`${trigger} w-40`}><SelectValue>{(v) => (v === 'all' ? 'All levels' : LEVEL_LABELS[v])}</SelectValue></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All levels</SelectItem>
              {REGISTER_LEVELS.map((l) => <SelectItem key={l} value={l}>{LEVEL_LABELS[l]}</SelectItem>)}
            </SelectContent>
          </Select>
          {classesAvailable && (
            <Select value={f.classId || 'all'} onValueChange={(v) => onChange({ classId: v === 'all' ? '' : v, sectionId: '' })}>
              <SelectTrigger className={`${trigger} w-36`}>
                <SelectValue>{(v) => (v === 'all' ? 'All classes' : <RichText text={classNameText(classes.find((c) => String(c.id) === v)?.name)} ordinal />)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All classes</SelectItem>
                {levelClasses.map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>)}
              </SelectContent>
            </Select>
          )}
          {cls && sections.length > 1 && (
            <Select value={f.sectionId || 'all'} onValueChange={(v) => onChange({ sectionId: v === 'all' ? '' : v })}>
              <SelectTrigger className={`${trigger} w-36`}><SelectValue>{(v) => (v === 'all' ? 'All sections' : sections.find((s) => String(s.id) === v)?.name)}</SelectValue></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All sections</SelectItem>
                {sections.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
        </>
      ) : (
        <Select value={f.register || 'all'} onValueChange={(v) => onChange({ register: v === 'all' ? '' : v })}>
          <SelectTrigger className={`${trigger} w-56`}><SelectValue>{(v) => (v === 'all' ? 'All registers' : REGISTER_LEVEL_LABELS[v])}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All registers</SelectItem>
            {REGISTER_LEVELS.map((l) => <SelectItem key={l} value={l}>{REGISTER_LEVEL_LABELS[l]}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
    </>
  )
}
