import { Link } from 'react-router'
import { ArrowRight, MessageCircle } from 'lucide-react'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { messageSummaryService } from '../services/messages.service'

// Home, for whoever sends the messages: how many WhatsApp messages wait. Nothing waits = hidden.
export default function MessagesToSend({ campusId }) {
  const q = useFeeQuery(`messages-home|${campusId ?? 'all'}`, () => messageSummaryService(campusId))
  const n = q.data?.toSend ?? 0
  if (!n) return null
  return (
    <Link to="/portal/messages" className="flex items-center gap-3 rounded-2xl border border-emerald-300 bg-emerald-50/70 px-3 py-2 text-sm hover:bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/20">
      <MessageCircle className="size-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
      <span className="min-w-0 flex-1"><b>{n} WhatsApp {n === 1 ? 'message waits' : 'messages wait'}</b> to be sent to parents and staff{q.data.testMode ? ' (test mode)' : ''}</span>
      <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">Open <ArrowRight className="size-3" /></span>
    </Link>
  )
}
