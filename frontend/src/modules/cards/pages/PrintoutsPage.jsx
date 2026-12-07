import { useMemo, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router'
import { toast } from 'sonner'
import { Pencil, Printer, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { createTemplateService, setUseService, templatesService, usesService } from '../services/cards.service'
import { useCardSample } from '../hooks/useCardSample'
import { PRINTOUTS, PRINTOUT_KINDS, isCardSize } from '../utils/design'
import { presetFor } from '../utils/presets'
import CardThumb from '../components/CardThumb'

const BUILT_IN = {
  admit_card: 'The software\'s own admit card (two per A4 page).',
  result_card: 'The software\'s own DMC (A4).',
  fee_card: 'The ready-made KPS fee card (two per A4 page).',
  roll_slip: 'The software\'s own roll number slip (two per A4 page).',
}

// Cards & certificates → Printouts: which design each printout uses at this campus. Built-in = the
// software's own layout; or a ready-made / own design of that kind (made in the designer). The
// pages that print them (Exams, Fees, Entry tests) use the choice at once.
export default function PrintoutsPage() {
  const { campusId, canDesign, withCampus } = useOutletContext()
  const navigate = useNavigate()
  const sample = useCardSample(campusId)
  const uses = useFeeQuery(`card-uses:${campusId}`, () => usesService(campusId))
  const list = useFeeQuery(`card-templates:${campusId}:false`, () => templatesService(campusId, false))
  const [busy, setBusy] = useState(null)
  const presets = useMemo(() => Object.fromEntries(PRINTOUT_KINDS.map((k) => [k, presetFor(k)?.make()])), [])
  const templates = list.data?.templates ?? []
  const canShare = Boolean(list.data?.canShare)

  const choose = async (purpose, templateId) => {
    setBusy(purpose)
    const r = await setUseService(campusId, purpose, templateId)
    setBusy(null)
    if (!r.success) { toast.error(r.message); return }
    toast.success(templateId ? 'Saved: this design is printed from now on' : 'Saved: the built-in layout is printed')
    uses.setData(r.data)
  }
  // a copy of the ready-made design to change, used at once
  const makeOwn = async (purpose) => {
    const p = presetFor(purpose)
    setBusy(purpose)
    const r = await createTemplateService(campusId, { name: p.name, kind: p.kind, audience: p.audience, design: p.make() })
    if (!r.success) { setBusy(null); toast.error(r.message); return }
    const s = await setUseService(campusId, purpose, r.data.template.id)
    setBusy(null)
    if (!s.success) { toast.error(s.message); return }
    navigate(withCampus(`/portal/cards/templates/${r.data.template.id}`))
  }

  if (uses.loading || list.loading) return <div className="grid gap-3 lg:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-56 rounded-xl" />)}</div>
  if (uses.error || list.error) return <p className="text-sm text-destructive">{uses.error || list.error}</p>

  return (
    <div className="space-y-3">
      <div>
        <h2 className="flex items-center gap-1.5 text-base font-semibold"><Printer className="size-4" /> Printouts</h2>
        <p className="text-xs text-muted-foreground">
          Choose the design each printout uses at this campus: the built-in layout, or a design made in Templates (ready-made or your own). Printing anywhere in the software uses the choice at once.
        </p>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {PRINTOUT_KINDS.map((purpose) => {
          const use = (uses.data?.uses ?? []).find((u) => u.purpose === purpose)
          const options = templates.filter((t) => t.kind === purpose)
          const chosen = options.find((t) => t.id === use?.templateId) ?? null
          const design = chosen?.design ?? (purpose === 'fee_card' ? presets.fee_card : null)
          const mayEdit = chosen && canDesign && (!chosen.shared || canShare)
          return (
            <div key={purpose} className="flex flex-col overflow-hidden rounded-xl border bg-card sm:flex-row">
              <div className="flex h-48 shrink-0 items-center justify-center bg-muted/40 p-3 sm:h-auto sm:w-52">
                {design
                  ? <CardThumb design={design} data={sample} box={isCardSize(design.size) ? 140 : 180} sides="front" />
                  : <span className="px-3 text-center text-xs text-muted-foreground">Built-in layout</span>}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2 p-3">
                <div>
                  <p className="font-medium">{PRINTOUTS[purpose].label}</p>
                  <p className="text-[11px] text-muted-foreground">Printed from {PRINTOUTS[purpose].where}.</p>
                </div>
                <Select value={use?.templateId ? String(use.templateId) : 'builtin'} disabled={!canDesign || busy === purpose}
                  onValueChange={(v) => v != null && choose(purpose, v === 'builtin' ? null : Number(v))}>
                  <SelectTrigger className="h-8 w-full"><SelectValue>{(v) => (v === 'builtin' ? 'Built-in layout' : options.find((t) => String(t.id) === v)?.name ?? use?.templateName ?? 'Design')}</SelectValue></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="builtin">Built-in layout</SelectItem>
                    {options.map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.name}{t.shared ? ' (both campuses)' : ''}</SelectItem>)}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  {chosen ? <>Using <b>{chosen.name}</b>{chosen.shared && <Badge variant="outline" className="ml-1 h-4 px-1 text-[10px]">Both campuses</Badge>}</> : BUILT_IN[purpose]}
                  {!options.length && ' No design of this kind yet.'}
                </p>
                {canDesign && (
                  <div className="mt-auto flex flex-wrap gap-1.5">
                    {mayEdit && <Button size="sm" variant="outline" onClick={() => navigate(withCampus(`/portal/cards/templates/${chosen.id}`))}><Pencil /> Edit this design</Button>}
                    <Button size="sm" variant={chosen ? 'ghost' : 'outline'} disabled={busy === purpose} onClick={() => makeOwn(purpose)}>
                      <Sparkles /> Make my own from the ready-made
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
