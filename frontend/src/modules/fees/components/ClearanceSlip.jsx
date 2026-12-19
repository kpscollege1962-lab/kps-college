import { classLabelText } from '@/modules/homework/utils/labels'
import { longDate, rupees } from '../utils/feeFormat'

// Fee clearance slip (A4 portrait: office copy and student copy one under the other): the
// student's fee account is closed, nothing is owed. Handed in with the SLC request.
export default function ClearanceSlip({ student, clearance, campusName, titleUrl }) {
  const closedOn = clearance.closedAt ? longDate(String(clearance.closedAt).slice(0, 10)) : ''
  return (
    <div className="fee-page space-y-[8mm] text-[11px] text-black">
      {['Student copy', 'Office copy'].map((copy) => (
        <div key={copy} className="border border-black p-[5mm]">
          {titleUrl
            ? <img src={titleUrl} alt="" className="mb-1 w-full object-contain" style={{ maxHeight: '22mm' }} />
            : <p className="text-center text-base font-bold uppercase">{campusName ?? ''}</p>}
          <div className="my-1 flex items-center justify-between border-y border-black py-0.5 font-semibold">
            <span>FEE CLEARANCE (ACCOUNT CLOSED) No. FC-{String(clearance.id).padStart(5, '0')}</span>
            <span className="uppercase">{copy}</span>
          </div>
          <table className="w-full">
            <tbody>
              <R k="Student" v={`${student.fullName ?? ''} (GR ${student.grNo ?? ''})`} />
              <R k="Father" v={student.fatherName} />
              <R k="Class" v={student.className ? classLabelText(student.className, student.sectionName) : ''} />
              <R k="Session" v={student.sessionName} />
              {student.leftOn && <R k="Left school on" v={longDate(student.leftOn)} />}
              <R k="Fees billed up to" v={clearance.lastMonth ?? '—'} />
              <R k="Total fee paid" v={rupees(clearance.paidTotal)} />
              <R k="Account closed on" v={closedOn} />
              {clearance.note && <R k="Note" v={clearance.note} />}
            </tbody>
          </table>
          <p className="mt-3 leading-relaxed">
            Certified that the above student owes <b>no fee dues</b> to the school and that the student&apos;s fee
            account has been closed by the accounts office. The school leaving certificate may be issued as far as
            fees are concerned.
          </p>
          <div className="mt-8 flex justify-between text-[10px]">
            <span>Closed by: {clearance.closedByName ?? ''}<br /><span className="mt-4 inline-block border-t border-black px-3">Accountant</span></span>
            <span className="self-end border-t border-black px-3">Principal / Campus Admin</span>
          </div>
        </div>
      ))}
    </div>
  )
}

function R({ k, v }) {
  return (
    <tr>
      <td className="w-[38%] py-0.5 pr-2 align-top text-neutral-700">{k}</td>
      <td className="py-0.5 align-top font-medium">{v}</td>
    </tr>
  )
}
