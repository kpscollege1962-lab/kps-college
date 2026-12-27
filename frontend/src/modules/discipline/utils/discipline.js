// Kinds of disciplinary record (server copy: backend/src/modules/discipline/utils/categories.js).
export const CATEGORIES = {
  misconduct: 'Misconduct',
  fighting: 'Fighting',
  bullying: 'Bullying / harassment',
  disrespect: 'Disrespect',
  cheating: 'Cheating',
  late_coming: 'Late coming',
  absence: 'Absence without leave',
  uniform: 'Uniform / appearance',
  mobile_phone: 'Mobile phone',
  property_damage: 'Damage to property',
  other: 'Other',
}

// quick picks for "Action taken" (typed text is fine too)
export const ACTIONS = ['Verbal warning', 'Written warning', 'Parents called', 'Written apology', 'Detention', 'Suspension', 'Counselling']

export const localToday = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const fmtDay = (d) => (d ? new Date(`${String(d).slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
export const fmtWhen = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '')
