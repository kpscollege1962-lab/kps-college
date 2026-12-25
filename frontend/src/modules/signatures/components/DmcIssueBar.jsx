import { useState } from 'react'
import { toast } from 'sonner'
import { BadgeCheck, Clock, Send, ThumbsUp, Undo2, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const when = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '')

// Issuing the DMCs of a class (step 54), inside the signing bar: the Controller issues once every
// line is signed; the Campus Admin / Principal / Super Admin approves or sends back; issued DMCs can
// be withdrawn. `state` = the DMC signing state, `act(kind, body)` -> service result.
export default function DmcIssueBar({ state, what, act }) {
  const [asking, setAsking] = useState(null) // 'back' | 'withdraw'
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const issue = state.issue
  const status = issue?.status ?? null

  const run = async (kind, body, okText) => {
    setBusy(true)
    const r = await act(kind, body)
    setBusy(false)
    if (!r.success) { toast.error(r.message); return false }
    toast.success(okText)
    return true
  }

  return (
    <>
      <span className="flex items-center gap-1.5 text-xs">
        {status === 'issued' ? (
          <><BadgeCheck className="size-3.5 text-emerald-600" /><b>Issued</b> · approved by {issue.decidedBy} · {when(issue.decidedAt)}: students see their result and DMC, each DMC has its QR check.</>
        ) : status === 'pending' ? (
          <><Clock className="size-3.5 text-amber-600" /><b>Waiting for approval</b> (Campus Admin, Principal or Super Admin) · issued by {issue.requestedBy} · {when(issue.requestedAt)}</>
        ) : status === 'returned' ? (
          <><XCircle className="size-3.5 text-red-600" /><b>Sent back</b> by {issue.decidedBy}: {issue.note}</>
        ) : status === 'withdrawn' ? (
          <><XCircle className="size-3.5 text-red-600" /><b>Withdrawn</b>{issue.decidedBy ? ` by ${issue.decidedBy}` : ''}: {issue.note}</>
        ) : state.complete ? (
          <>Every line is signed: the Controller issues the DMCs for approval.</>
        ) : (
          <>Not issued: students see their result only after every line is signed, the DMCs are issued and approved.</>
        )}
      </span>
      <span className="ml-auto flex flex-wrap gap-1">
        {state.canIssue && (
          <Button type="button" size="xs" disabled={busy} onClick={() => run('issue', {}, 'Sent for approval')}>
            <Send className="mr-1 size-3" />Issue DMCs
          </Button>
        )}
        {state.canApprove && (
          <>
            <Button type="button" size="xs" disabled={busy} onClick={() => run('decide', { approve: true }, 'Approved: the DMCs are issued')}>
              <ThumbsUp className="mr-1 size-3" />Approve
            </Button>
            <Button type="button" size="xs" variant="outline" disabled={busy} onClick={() => { setText(''); setAsking('back') }}>Send back</Button>
          </>
        )}
        {!state.canApprove && state.canCancelRequest && (
          <Button type="button" size="xs" variant="outline" disabled={busy} onClick={() => run('decide', { approve: false, note: 'Taken back by the Controller' }, 'Request taken back')}>
            <Undo2 className="mr-1 size-3" />Take the request back
          </Button>
        )}
        {state.canWithdrawIssue && (
          <Button type="button" size="xs" variant="outline" disabled={busy} onClick={() => { setText(''); setAsking('withdraw') }}>Withdraw the issue</Button>
        )}
      </span>
      {asking && (
        <Dialog open onOpenChange={(o) => !o && !busy && setAsking(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{asking === 'back' ? 'Send the DMCs back' : 'Withdraw the issued DMCs'}</DialogTitle>
              <DialogDescription>
                {asking === 'back'
                  ? `The DMCs of ${what} go back to the Controller. The signatures stay; say what has to be fixed.`
                  : `Students no longer see the DMCs of ${what}, and their QR checks say Cancelled. They can be issued again later.`}
              </DialogDescription>
            </DialogHeader>
            <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={300} placeholder="Reason" autoFocus />
            <DialogFooter>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setAsking(null)}>Cancel</Button>
              <Button type="button" disabled={busy || !text.trim()}
                onClick={async () => {
                  const okDone = asking === 'back'
                    ? await run('decide', { approve: false, note: text.trim() }, 'Sent back')
                    : await run('withdraw', { reason: text.trim() }, 'Issue withdrawn')
                  if (okDone) setAsking(null)
                }}>
                {asking === 'back' ? 'Send back' : 'Withdraw'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
