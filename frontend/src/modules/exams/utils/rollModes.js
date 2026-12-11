// How roll numbers are given: the same three choices for one campus (RollNumbersPage) and for an
// exam of both campuses (SchoolExamsPage, Roll numbers tab).
export const ROLL_MODES = [
  { value: 'classwise', label: 'Class-wise', hint: 'Each class on its own, class number in front: class 3 → 301, 302 …' },
  { value: 'running', label: 'One running number', hint: 'All the classes one after another from the first number.' },
  { value: 'grno', label: 'GR No. as roll number', hint: "Each student's GR number becomes the roll number." },
]
