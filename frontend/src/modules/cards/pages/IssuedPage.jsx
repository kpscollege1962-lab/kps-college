import { Link, useOutletContext } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { issuesService } from '../services/cards.service'
import { KINDS } from '../utils/design'
import { dmy, todayIso } from '../utils/fields'

// Cards & certificates → Issued: every issue of this campus, newest first.
export default function IssuedPage() {
  const { campusId, withCampus } = useOutletContext()
  const list = useFeeQuery(`card-issues:${campusId}`, () => issuesService(campusId))
  const issues = list.data?.issues ?? []

  if (list.loading) return <Skeleton className="h-64 rounded-xl" />
  if (list.error) return <p className="text-sm text-destructive">{list.error}</p>
  if (!issues.length) return <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nothing issued yet.</div>

  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">Title</th>
            <th className="px-3 py-2 font-medium">What</th>
            <th className="px-3 py-2 font-medium">Issued</th>
            <th className="px-3 py-2 font-medium">Valid until</th>
            <th className="px-3 py-2 text-right font-medium">People</th>
            <th className="px-3 py-2 font-medium">State</th>
          </tr>
        </thead>
        <tbody>
          {issues.map((i) => (
            <tr key={i.id} className="border-b last:border-b-0 hover:bg-muted/30">
              <td className="px-3 py-2">
                <Link to={withCampus(`/portal/cards/issued/${i.id}`)} className="font-medium text-primary hover:underline">{i.title}</Link>
                {i.templateName && i.templateName !== i.title && <span className="block text-xs text-muted-foreground">{i.templateName}</span>}
              </td>
              <td className="px-3 py-2 text-muted-foreground">{KINDS[i.kind]} · {i.audience === 'staff' ? 'Staff' : 'Students'}</td>
              <td className="px-3 py-2 tabular-nums">{dmy(i.issueDate)}<span className="block text-xs text-muted-foreground">{i.issuedBy}</span></td>
              <td className="px-3 py-2 tabular-nums">{i.validUntil ? dmy(i.validUntil) : '—'}</td>
              <td className="px-3 py-2 text-right tabular-nums">
                {i.people}
                {i.withdrawn > 0 && <span className="block text-xs text-muted-foreground">{i.withdrawn} withdrawn</span>}
              </td>
              <td className="px-3 py-2">
                {i.status === 'withdrawn'
                  ? <Badge variant="destructive">Withdrawn</Badge>
                  : i.validUntil && i.validUntil < todayIso()
                    ? <Badge variant="secondary">Expired</Badge>
                    : <Badge variant="outline" className="border-emerald-500/50 text-emerald-700 dark:text-emerald-400">In force</Badge>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
