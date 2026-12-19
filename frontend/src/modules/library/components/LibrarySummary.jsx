import { useNavigate } from 'react-router'
import { Stat } from '@/modules/finance/components/Bits'
import { rs } from '../utils/libraryFormat'

// The figure tiles of the library (Summary tab, the librarian's Home)
export default function LibrarySummaryTiles({ s, linkQuery = '' }) {
  const navigate = useNavigate()
  return (
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      <Stat label="Titles" value={s.titles} sub={`${s.copies.total} copies · ${s.copies.available} on the shelf`} onClick={() => navigate(`/portal/library/books${linkQuery}`)} />
      <Stat label="Lent out now" value={s.onLoan} sub={`${s.issuedInPeriod} lent, ${s.returnedInPeriod} back in the period`} onClick={() => navigate(`/portal/library/loans${linkQuery}`)} />
      <Stat label="Overdue" value={s.overdue} sub={s.overdue ? 'books past their due date' : 'none late'} tone={s.overdue ? 'red' : 'green'} onClick={() => navigate(`/portal/library/loans${linkQuery}`)} />
      <Stat label="Unpaid fines" value={rs(s.unpaidFines)} sub={`${rs(s.finesCollected)} collected in the period`} tone={s.unpaidFines ? 'amber' : null} onClick={() => navigate(`/portal/library/fines${linkQuery}`)} />
    </div>
  )
}
