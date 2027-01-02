import { useEffect } from 'react'
import { useSearchParams } from 'react-router'
import { useAbility } from '@casl/react'
import { FlaskConical, MailWarning, MessageCircle } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'
import CampusFilter from '@/shells/portal/components/CampusFilter'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { messageSummaryService } from '../services/messages.service'
import ToSendTab from '../components/ToSendTab'
import HistoryTab from '../components/HistoryTab'
import WrongNumbersTab from '../components/WrongNumbersTab'
import SettingsTab from '../components/SettingsTab'

// Messages to parents and staff: the software writes them when something happens (child absent,
// challan made, result out …). Emails go out by themselves; WhatsApp messages wait under "To send"
// until the office opens them in WhatsApp. URL: tab, campus, kind, status …
export default function MessagesPage() {
  const ability = useAbility(AbilityContext)
  const scope = useCampusScope({ allowAll: true, defaultAll: true })
  const [params, setParams] = useSearchParams()
  const canSend = ability.can('send', 'Message')
  const canSet = ability.can('update', 'MessageSettings')
  const tabs = [['send', 'To send'], ['history', 'History'], ['numbers', 'Wrong numbers'], ...(canSet ? [['settings', 'Settings']] : [])]
  const tab = tabs.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'send'
  const open = (t) => {
    const next = new URLSearchParams()
    if (params.get('campus')) next.set('campus', params.get('campus'))
    if (t !== 'send') next.set('tab', t)
    setParams(next, { replace: true })
  }
  const ready = scope.campusId || scope.isAll
  const q = useFeeQuery(ready ? `messages|${scope.campusId ?? 'all'}` : null, () => messageSummaryService(scope.campusId))
  const { reload } = q
  // new messages keep coming while the page is open
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) reload() }, 60000)
    return () => clearInterval(timer)
  }, [reload])
  const s = q.data
  // n messages sent / put back here: the number on the tab follows without asking the server again
  const changed = (n) => (typeof n === 'number' ? q.setData((d) => (d ? { ...d, toSend: Math.max(0, d.toSend + n) } : d)) : reload())

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><MessageCircle className="size-6" />Messages</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">The software writes the messages to parents and staff. Emails go out by themselves; WhatsApp messages are sent from here, one click each.</p>
        </div>
        <CampusFilter scope={scope} />
      </div>

      {q.loading && !s && <Skeleton className="h-40 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {s && !s.ready && <Alert><AlertDescription>The messages start once the database step 75 is run (npm run db:migrate:apply).</AlertDescription></Alert>}

      {s?.ready && (
        <>
          {s.testMode && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
              <FlaskConical className="size-4 shrink-0" />
              <span className="min-w-0 flex-1">
                <b>Test mode: no parent gets anything.</b>{' '}
                {s.testPhone || s.testEmail
                  ? <>Every message goes to {[s.testPhone && `WhatsApp ${s.testPhone}`, s.testEmail].filter(Boolean).join(' and ')}.</>
                  : 'Write your own number and email under Settings to try it.'}
              </span>
              {canSet && tab !== 'settings' && <Button type="button" size="sm" variant="outline" onClick={() => open('settings')}>Settings</Button>}
            </div>
          )}
          {(s.email.error || (!s.email.ready && canSet)) && (
            <div className="flex items-start gap-3 rounded-xl border border-border bg-card px-3 py-2 text-sm">
              <MailWarning className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <span>{s.email.ready ? <><b>Emails are not going out:</b> {s.email.error}</> : <><b>Email is not set up yet.</b> Fill SMTP_USER and SMTP_PASS in the file backend/.env on the server and start the backend again. WhatsApp works without it.</>}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-1 border-b border-border" role="tablist">
            {tabs.map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => open(k)}
                className={cn('-mb-px border-b-2 px-3 py-2 text-sm font-medium', tab === k ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground')}>
                {label}{k === 'send' && s.toSend > 0 && <span className="ml-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[11px] text-primary-foreground">{s.toSend}</span>}
                {k === 'history' && s.failedThisWeek > 0 && <span className="ml-1.5 rounded-full bg-red-600 px-1.5 py-0.5 text-[11px] text-white" title="Not sent, last 7 days">{s.failedThisWeek}</span>}
              </button>
            ))}
          </div>

          {tab === 'send' && <ToSendTab key={scope.campusId ?? 'all'} scope={scope} canSend={canSend} total={s.toSend} onChange={changed} />}
          {tab === 'history' && <HistoryTab key={scope.campusId ?? 'all'} scope={scope} canSend={canSend} onChange={q.reload} />}
          {tab === 'numbers' && <WrongNumbersTab key={scope.campusId ?? 'all'} scope={scope} />}
          {tab === 'settings' && <SettingsTab campusId={scope.campusId} onChange={q.reload} />}
        </>
      )}
    </div>
  )
}
