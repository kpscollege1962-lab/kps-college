import { useState } from 'react'
import { useNavigate, useOutletContext, useParams } from 'react-router'
import { BadgeCheck, CircleAlert, Clock, Search, ShieldX } from 'lucide-react'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { Container, PageTitle } from '@/modules/website/public/SiteParts'
import { verifyService } from '../services/cards.service'
import { KINDS } from '../utils/design'
import { dmy } from '../utils/fields'

const STATES = {
  valid: { icon: BadgeCheck, title: 'Genuine', text: 'This card / certificate was issued by the school and is in force.', tone: 'border-emerald-200 bg-emerald-50 text-emerald-800', ic: 'text-emerald-600' },
  expired: { icon: Clock, title: 'Genuine, but expired', text: 'It was issued by the school; its validity has ended.', tone: 'border-amber-200 bg-amber-50 text-amber-900', ic: 'text-amber-600' },
  withdrawn: { icon: ShieldX, title: 'Withdrawn', text: 'The school has withdrawn this card / certificate. It is no longer valid.', tone: 'border-red-200 bg-red-50 text-red-800', ic: 'text-red-600' },
  unsigned: { icon: Clock, title: 'Not signed', text: 'The school issued this certificate, but it is not signed (or its signature was cancelled). Ask the school office.', tone: 'border-amber-200 bg-amber-50 text-amber-900', ic: 'text-amber-600' },
}
// a DMC's check number (step 52)
const DMC_STATES = {
  valid: { icon: BadgeCheck, title: 'Genuine', text: 'This DMC was digitally signed and issued by the school. The result below is what was issued: compare it with the paper.', tone: 'border-emerald-200 bg-emerald-50 text-emerald-800', ic: 'text-emerald-600' },
  changed: { icon: CircleAlert, title: 'Result changed', text: 'This result has changed since it was signed. The signed result is shown below; ask the school office for the current DMC.', tone: 'border-amber-200 bg-amber-50 text-amber-900', ic: 'text-amber-600' },
  cancelled: { icon: ShieldX, title: 'Not valid now', text: 'The school has taken this DMC back (withdrawn, or the result is being corrected). This DMC is not valid now.', tone: 'border-red-200 bg-red-50 text-red-800', ic: 'text-red-600' },
}
const WORD = { pass: 'Passed', fail: 'Failed', pending: 'Pending' }
const num = (v) => (v === null || v === undefined ? '' : Number(v).toLocaleString('en-GB', { maximumFractionDigits: 2 }))
const when = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const mark = (x) => (x.attendance === 'absent' ? 'Absent' : x.attendance === 'exempt' ? 'Exempt' : num(x.obtained))

function SignedBy({ list }) {
  if (!list?.length) return null
  return (
    <div className="border-t px-4 py-3 text-sm">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Digitally signed by</p>
      {list.map((x) => <p key={x.title} className="text-slate-900">{x.title}: <span className="font-semibold">{x.name}</span> <span className="text-slate-500">({when(x.at)}{x.appliedBySuper ? ', put on by the Super Admin' : ''})</span></p>)}
    </div>
  )
}

function DmcResult({ r }) {
  return (
    <>
      <div className="flex gap-4 p-4">
        {r.photoUrl && <img src={r.photoUrl} alt="" className="h-28 w-24 shrink-0 rounded-lg border object-cover" />}
        <dl className="grid min-w-0 flex-1 grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-slate-500">Name</dt><dd className="font-semibold text-slate-900">{r.name || '—'}</dd>
          <dt className="text-slate-500">Class</dt><dd className="text-slate-900">{[r.className, r.section].filter(Boolean).join(' ')}{r.rollNo ? ` · Roll No. ${r.rollNo}` : ''}</dd>
          <dt className="text-slate-500">Exam</dt><dd className="text-slate-900">{r.examName}</dd>
          <dt className="text-slate-500">By</dt><dd className="text-slate-900">{[r.schoolName, r.campusName].filter(Boolean).join(', ')}</dd>
          <dt className="text-slate-500">Number</dt><dd className="font-mono text-slate-900">{r.code}</dd>
        </dl>
      </div>
      <div className="overflow-x-auto px-4 pb-3">
        <table className="w-full border-collapse text-sm">
          <thead><tr className="border-b text-left text-xs text-slate-500"><th className="py-1 pr-2 font-medium">Subject</th><th className="py-1 pr-2 text-right font-medium">Total</th><th className="py-1 text-right font-medium">Obtained</th></tr></thead>
          <tbody className="divide-y">
            {r.subjects.map((x) => (
              <tr key={x.subject} className={x.passed === false ? 'text-red-700' : 'text-slate-900'}>
                <td className="py-1 pr-2">{x.subject}</td><td className="py-1 pr-2 text-right">{num(x.total)}</td><td className="py-1 text-right font-medium">{mark(x)}</td>
              </tr>
            ))}
            <tr className="font-semibold text-slate-900"><td className="py-1 pr-2">Total</td><td className="py-1 pr-2 text-right">{num(r.max)}</td><td className="py-1 text-right">{num(r.obtained)}</td></tr>
          </tbody>
        </table>
        <p className="mt-2 text-sm text-slate-900">
          {r.percent != null && <>{num(r.percent)}% · </>}Grade {r.grade ?? '—'} · <span className="font-semibold">{WORD[r.result] ?? r.result}</span>
          {r.classPosition ? ` · Position in class: ${r.classPosition}` : ''}{r.remarks ? ` · ${r.remarks}` : ''}
        </p>
        {r.overall && <p className="text-sm text-slate-900">Overall result: {num(r.overall.obtained)} / {num(r.overall.total)}{r.overall.percent != null ? ` (${num(r.overall.percent)}%)` : ''} · Grade {r.overall.grade ?? '—'} · {WORD[r.overall.result] ?? ''}</p>}
      </div>
    </>
  )
}

// /verify/:code (public, no sign-in): the page a card's QR code opens. Shows whether the card is
// genuine, expired or withdrawn, with the name and photo it was issued with.
export default function VerifyPage() {
  const { code = '' } = useParams()
  const { site } = useOutletContext() ?? {}
  const navigate = useNavigate()
  const [typed, setTyped] = useState(code)
  const q = useFeeQuery(code ? `verify:${code}` : null, () => verifyService(code))
  const r = q.data
  const s = r ? (r.type === 'dmc' ? DMC_STATES[r.state] ?? DMC_STATES.cancelled : STATES[r.state] ?? STATES.valid) : null
  const Icon = s?.icon

  return (
    <>
      <PageTitle title="Check a card" school={site?.content?.general?.schoolName} />
      <section className="bg-slate-50 py-12 sm:py-16">
        <Container className="max-w-xl">
          <h1 className="text-center text-2xl font-bold text-[#1c1f52] sm:text-3xl">Check a card, certificate or DMC</h1>
          <p className="mt-1 text-center text-sm text-slate-500">Scan the QR code on the card, certificate or DMC, or type its number.</p>
          <form className="mx-auto mt-6 flex max-w-sm gap-2" onSubmit={(e) => { e.preventDefault(); const c = typed.trim().toUpperCase(); if (c) navigate(`/verify/${encodeURIComponent(c)}`) }}>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Card number, e.g. K7Q2M9XH4P" maxLength={16}
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono uppercase tracking-wider text-slate-900 outline-none focus:border-[#3b3f98] focus:ring-2 focus:ring-[#3b3f98]/20" />
            <button type="submit" className="flex h-10 items-center gap-1.5 rounded-lg bg-[#3b3f98] px-4 text-sm font-medium text-white hover:bg-[#24275f]"><Search className="size-4" /> Check</button>
          </form>

          {code && q.loading && <p className="mt-8 text-center text-sm text-slate-500">Checking…</p>}
          {code && q.error && (
            <div className="mt-8 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
              <CircleAlert className="mt-0.5 size-5 shrink-0 text-red-600" />
              <div><p className="font-semibold">Not found</p><p className="text-sm">{q.error}. Check the number, or ask the school office.</p></div>
            </div>
          )}
          {r && s && (
            <div className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className={`flex items-start gap-3 border-b p-4 ${s.tone}`}>
                <Icon className={`mt-0.5 size-6 shrink-0 ${s.ic}`} />
                <div><p className="text-lg font-semibold">{s.title}</p><p className="text-sm">{s.text}</p></div>
              </div>
              {r.type === 'dmc' ? <DmcResult r={r} /> : (
              <div className="flex gap-4 p-4">
                {r.photoUrl && <img src={r.photoUrl} alt="" className="h-28 w-24 shrink-0 rounded-lg border object-cover" />}
                <dl className="grid min-w-0 flex-1 grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  <dt className="text-slate-500">Name</dt><dd className="font-semibold text-slate-900">{r.name || '—'}</dd>
                  {r.detail && <><dt className="text-slate-500">{r.audience === 'staff' ? 'Role' : 'Class'}</dt><dd className="text-slate-900">{r.detail}</dd></>}
                  <dt className="text-slate-500">Document</dt><dd className="text-slate-900">{r.title} <span className="text-slate-500">({KINDS[r.kind] ?? r.kind})</span></dd>
                  <dt className="text-slate-500">Issued</dt><dd className="text-slate-900">{dmy(r.issueDate)}{r.validUntil ? `, valid until ${dmy(r.validUntil)}` : ''}</dd>
                  <dt className="text-slate-500">By</dt><dd className="text-slate-900">{[r.schoolName, r.campusName].filter(Boolean).join(', ')}</dd>
                  <dt className="text-slate-500">Number</dt><dd className="font-mono text-slate-900">{r.code}</dd>
                </dl>
              </div>
              )}
              <SignedBy list={r.signedBy} />
            </div>
          )}
        </Container>
      </section>
    </>
  )
}
