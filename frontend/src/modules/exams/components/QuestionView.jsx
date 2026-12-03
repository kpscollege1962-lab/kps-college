import { cn } from '@/lib/utils'
import RichText from '@/modules/homework/components/RichText'
import { OPTION_LETTERS, shuffledRight } from '../utils/contentFormat'

// A question as text: the question, its picture, MCQ options (correct one marked when showAnswer)
// and, with showAnswer, the answer key.
export default function QuestionView({ q, showAnswer = false, compact = false }) {
  return (
    <div className={cn('min-w-0 space-y-1', compact && 'text-sm')}>
      <p dir="auto" className="whitespace-pre-wrap break-words"><RichText text={q.text} /></p>
      {q.imageUrl && <img src={q.imageUrl} alt="" className={cn('rounded border border-border', compact ? 'max-h-20' : 'max-h-40')} />}
      {q.type === 'mcq' && q.options && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 sm:grid-cols-4">
          {q.options.map((o, i) => (
            <span key={i} dir="auto" className={cn('text-sm', showAnswer && q.correctOption === i && 'rounded-full px-1.5 font-semibold text-emerald-700 ring-2 ring-emerald-500 dark:text-emerald-400')}>
              ({OPTION_LETTERS[i]}) <RichText text={o.text} />
            </span>
          ))}
        </div>
      )}
      {q.type === 'matching' && q.options && (
        <div className="grid grid-cols-2 gap-x-6 text-sm">
          <div>{q.options.map((o, i) => <p key={i} dir="auto">{i + 1}. <RichText text={o.left} /></p>)}</div>
          <div>{shuffledRight(q).map((o, i) => <p key={i} dir="auto">({OPTION_LETTERS[i] ?? i + 1}) <RichText text={o.text} /></p>)}</div>
        </div>
      )}
      {showAnswer && q.type === 'matching' && q.options && (
        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          Answer: {q.options.map((_, i) => `${i + 1}–${OPTION_LETTERS[shuffledRight(q).findIndex((x) => x.from === i)]}`).join(', ')}
        </p>
      )}
      {showAnswer && q.type === 'true_false' && (
        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Answer: {q.correctOption === 0 ? 'True' : 'False'}</p>
      )}
      {showAnswer && q.answer && !['mcq', 'true_false', 'matching'].includes(q.type) && (
        <p dir="auto" className="whitespace-pre-wrap text-xs text-muted-foreground"><span className="font-semibold">Key: </span><RichText text={q.answer} /></p>
      )}
    </div>
  )
}
