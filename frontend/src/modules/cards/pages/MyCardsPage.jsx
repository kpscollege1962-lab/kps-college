import { toast } from 'sonner'
import { Download, FileDown, IdCard, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { myCardsService } from '../services/cards.service'
import { KINDS, isCardSize } from '../utils/design'
import { cardData, dmy, todayIso } from '../utils/fields'
import CardThumb from '../components/CardThumb'
import CardPrint from '../components/CardPrint'
import { useCardExport } from '../components/useCardExport'

// /portal/my-cards: the signed-in student's / staff member's own cards and certificates (issued,
// not withdrawn). Download as a picture or PDF, or print.
export default function MyCardsPage() {
  const q = useFeeQuery('my-cards', () => myCardsService())
  const printJob = usePrintJob()
  const exporter = useCardExport()
  const cards = q.data?.cards ?? []

  const download = async (c, format) => {
    const r = await exporter.download(c.issue.design, cardData(c.issue, c), format, `${c.issue.title} - ${c.data?.name ?? c.code}`)
    if (!r.success) toast.error(r.message)
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My cards &amp; certificates</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">Cards and certificates the school has issued to you. Download or print them any time.</p>
      </div>

      {q.loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1].map((i) => <Skeleton key={i} className="h-72 rounded-xl" />)}</div>
      ) : q.error ? (
        <p className="text-sm text-destructive">{q.error}</p>
      ) : !cards.length ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          <IdCard className="size-8 opacity-50" />
          Nothing issued to you yet. When the school issues your ID card or a certificate, it appears here.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {cards.map((c) => {
            const small = isCardSize(c.issue.design.size)
            const expired = c.issue.validUntil && c.issue.validUntil < todayIso()
            return (
              <div key={c.id} className="flex flex-col overflow-hidden rounded-xl border bg-card">
                <div className="flex min-h-56 items-center justify-center bg-muted/40 p-4">
                  <CardThumb design={c.issue.design} data={cardData(c.issue, c)} box={small ? 160 : 300} sides={small ? 'both' : 'front'} />
                </div>
                <div className="flex flex-1 flex-col gap-2 p-3">
                  <div>
                    <p className="font-medium leading-tight">{c.issue.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                      <Badge variant="secondary">{KINDS[c.issue.kind]}</Badge>
                      <span>Issued {dmy(c.issue.issueDate)}</span>
                      {c.issue.validUntil && <span>· valid until {dmy(c.issue.validUntil)}</span>}
                      {expired && <Badge variant="outline">Expired</Badge>}
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">Card number {c.code}{c.issue.campusName ? ` · ${c.issue.campusName}` : ''}</p>
                  </div>
                  <div className="mt-auto flex flex-wrap gap-1.5">
                    <Button size="sm" disabled={exporter.busy} onClick={() => download(c, 'pdf')}><FileDown /> PDF</Button>
                    <Button size="sm" variant="outline" disabled={exporter.busy} onClick={() => download(c, 'png')}><Download /> Picture</Button>
                    <Button size="sm" variant="ghost" onClick={() => printJob.print(<CardPrint design={c.issue.design} cards={[{ key: c.id, data: cardData(c.issue, c) }]} />)}><Printer /> Print</Button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
      {printJob.portal}
      {exporter.portal}
    </div>
  )
}
