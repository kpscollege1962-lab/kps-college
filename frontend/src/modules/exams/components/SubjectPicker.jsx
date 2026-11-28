import { classNameText } from '@/modules/homework/utils/labels'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { subjectKey } from '../utils/contentFormat'

const label = (s) => (s ? `${s.subject} · ${s.classNames.map(classNameText).join(', ')}` : 'Subject')

// Subject + class level (the classes at that level shown) from /exam-content/subjects.
export default function SubjectPicker({ subjects, value, onChange, className = 'w-72' }) {
  return (
    <Select value={value ?? ''} onValueChange={onChange}>
      <SelectTrigger className={`h-8 ${className}`}>
        <SelectValue>{(v) => label(subjects.find((s) => subjectKey(s) === v))}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {subjects.map((s) => <SelectItem key={subjectKey(s)} value={subjectKey(s)}>{label(s)}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}
