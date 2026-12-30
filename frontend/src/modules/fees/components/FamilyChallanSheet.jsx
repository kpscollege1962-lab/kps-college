import ChallanBanks from './ChallanBanks'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { challanTitle, longDate, rupees } from '../utils/feeFormat'

const COPIES = ['Bank copy', 'School copy', 'Parent copy']

// One family challan (brothers / sisters together) on one A4 landscape page, three copies: each
// child with their fee lines, and the family total. Paying it pays every child's challan. A child
// of the other campus (challan with campusName / campusId) is named with the campus; the first
// challan is the printing campus's. Each child's passport photo (35:45) sits beside their lines;
// no photo = an empty "Photo" box of the same size, so every child's block lines up.
export default function FamilyChallanSheet({ challans, settings, titleUrl }) {
  return (
    <div className="fee-page grid grid-cols-3 gap-[6mm] text-[10px] leading-snug text-black">
      {COPIES.map((copy) => <Copy key={copy} copy={copy} challans={challans} settings={settings} titleUrl={titleUrl} />)}
    </div>
  )
}

function Copy({ copy, challans, settings, titleUrl }) {
  const campus = settings?.campus
  const fine = Number(settings?.lateFineAmount) || 0
  const first = challans[0]
  const due = challans.map((c) => c.dueDate).sort()[0]
  const balance = challans.reduce((s, c) => s + c.balance, 0)
  const lateTotal = challans.reduce((s, c) => s + c.balance + (!c.group && !c.items.some((i) => i.kind === 'fine') && !c.fineWaived && fine > 0 ? fine : 0), 0)

  return (
    <div className="flex flex-col border border-black p-[3mm]" style={{ minHeight: '180mm' }}>
      {titleUrl
        ? <img src={titleUrl} alt="" className="mb-1 w-full object-contain" style={{ maxHeight: '20mm' }} />
        : <p className="text-center text-sm font-bold uppercase">{campus?.name ?? 'Fee challan'}</p>}
      <div className="my-1 flex items-center justify-between border-y border-black py-0.5 font-semibold">
        <span>FAMILY {challanTitle(first)}</span><span className="uppercase">{copy}</span>
      </div>
      <ChallanBanks settings={settings} challan={first} />
      <p><b>Family no:</b> {first.familyNo} · <b>Month:</b> {first.period}</p>
      <p className="mb-1"><b>Father:</b> {first.student?.fatherName ?? ''}</p>

      {challans.map((c) => (
        <div key={c.id} className="mb-1 border border-black">
          <p className="border-b border-black px-1 font-semibold">
            {c.student?.fullName} · <RichText text={classLabelText(c.class?.className, c.class?.sectionName)} ordinal /> · GR {c.student?.grNo}
            {c.campusName && c.campusId !== first.campusId && <> · <b>{c.campusName}</b></>}
            <span className="float-right font-normal">{c.challanNo}</span>
          </p>
          <div className="flex items-stretch">
            <ChildPhoto url={c.student?.photoUrl} />
            <div className="min-w-0 flex-1">
              {c.items.map((i) => (
                <p key={i.id} className="flex justify-between px-1"><span>{i.label}</span><span>{rupees(i.amount)}</span></p>
              ))}
              {c.paid > 0 && <p className="flex justify-between px-1"><span>Already paid</span><span>{rupees(-c.paid)}</span></p>}
            </div>
          </div>
          <p className="flex justify-between border-t border-black px-1 font-semibold"><span>Balance</span><span>{rupees(c.balance)}</span></p>
        </div>
      ))}

      <div className="mt-1 space-y-0.5 border-2 border-black p-1">
        <p className="flex justify-between font-bold"><span>Family total by {longDate(due)}</span><span>{rupees(balance)}</span></p>
        {balance > 0 && lateTotal !== balance && <p className="flex justify-between"><span>Payable after due date</span><span>{rupees(lateTotal)}</span></p>}
      </div>
      {settings?.challanNote && <p className="mt-1 text-[9px]">{settings.challanNote}</p>}
      <div className="mt-auto flex justify-between pt-5 text-[9px]">
        <span className="border-t border-black px-2">Depositor</span>
        <span className="border-t border-black px-2">Received by / stamp</span>
      </div>
    </div>
  )
}

// passport shape 35:45, small enough for several children on one copy
function ChildPhoto({ url }) {
  return (
    <div className="m-[1mm] mr-0 flex shrink-0 items-center justify-center overflow-hidden border border-black text-[7px] text-gray-500"
      style={{ width: '14mm', height: '18mm' }}>
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : 'Photo'}
    </div>
  )
}
