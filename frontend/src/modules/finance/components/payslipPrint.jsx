import CardPrint from '@/modules/cards/components/CardPrint'
import { payslipData } from '@/modules/cards/utils/printoutData'
import PayslipSheet from './PayslipSheet'

// Payslips to print: the design chosen in Cards & certificates → Printouts (pd = usePrintDesign /
// GET print-design: { design, common }), or the software's own payslip. slips carry staffName.
export const payslipsNode = (pd, slips, { period, status, titleUrl } = {}) => (pd?.design
  ? <CardPrint design={pd.design} cards={slips.map((s) => ({ key: s.id, data: payslipData(pd.common ?? {}, s, s.period ?? period, s.status ?? status) }))} />
  : <div className="space-y-0">{slips.map((s) => <PayslipSheet key={s.id} slip={s} period={s.period ?? period} status={s.status ?? status} titleUrl={titleUrl} />)}</div>)
