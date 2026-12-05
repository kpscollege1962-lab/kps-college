import { ChevronRight, Users } from 'lucide-react'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'

const ACADEMIC_LEVEL_LABEL = {
  pre_primary: 'Pre-Primary',
  primary: 'Primary',
  middle: 'Middle',
  secondary: 'Secondary',
  higher_secondary: 'Higher Secondary',
}

// One small tile per class: click it to see the class's students.
// Fee amounts are set for one or many classes with "Set fees for classes" above the tiles.
export default function FeeClassCard({ classGroup, onViewStudents }) {
  const sectionCount = (classGroup.sections ?? []).length
  const level = ACADEMIC_LEVEL_LABEL[classGroup.academic_level] ?? classGroup.academic_level

  return (
    <button
      type="button"
      onClick={onViewStudents}
      title="See the students of this class"
      className="group flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 text-left transition hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex h-9 min-w-9 max-w-[45%] shrink-0 items-center justify-center truncate rounded-lg px-2 bg-primary/10 text-sm font-bold text-primary">
        <RichText text={classNameText(classGroup.name)} ordinal />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs text-muted-foreground">{level}</span>
        <span className="flex items-center gap-1 whitespace-nowrap text-xs text-muted-foreground">
          <Users className="size-3" /> {sectionCount} section{sectionCount !== 1 ? 's' : ''}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
    </button>
  )
}
