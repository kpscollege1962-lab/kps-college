import { Fragment, useMemo } from 'react'
import katex from 'katex'
import 'katex/dist/katex.min.css'
// \ce{…} for chemistry (H2O, reactions)
import 'katex/contrib/mhchem'
import RichText from '@/modules/homework/components/RichText'
import { mathPieces } from '@/lib/mathText'

// Text with maths: everything between $ … $ is a formula (LaTeX, drawn by KaTeX: $\sqrt{x}$,
// $\frac{a}{b}$, $x^{2}$); the rest is normal text (RichText: Urdu fonts, ordinals, Mr. / Miss).
// A dollar sign that is not maths is typed \$. A formula that cannot be read shows as typed (red).
// Used by the question bank / paper making (screen, question paper and answer key prints).
// what the visual formula editor (MathLive) may write that KaTeX does not know
const EDITOR_MACROS = {
  '\\placeholder': '\\square',
  '\\differentialD': '\\mathrm{d}',
  '\\exponentialE': '\\mathrm{e}',
  '\\imaginaryI': '\\mathrm{i}',
}

const render = (tex) => {
  try {
    return katex.renderToString(tex, { throwOnError: true, output: 'html', strict: 'ignore', trust: false, macros: EDITOR_MACROS })
  } catch {
    return null
  }
}

function Formula({ tex }) {
  const html = useMemo(() => render(tex), [tex])
  if (html === null) return <span className="text-red-600" title="This formula cannot be read">${tex}$</span>
  // KaTeX's own markup (trust: false = no links / html from the text)
  return <span className="math-inline" dir="ltr" dangerouslySetInnerHTML={{ __html: html }} />
}

export default function MathText({ text, ordinal = false }) {
  const value = String(text ?? '')
  if (!value.includes('$')) return <RichText text={value} ordinal={ordinal} />
  return (
    <>
      {mathPieces(value).map((p, i) => (p.math
        ? <Formula key={i} tex={p.text} />
        : <Fragment key={i}><RichText text={p.text} ordinal={ordinal && i === 0} /></Fragment>))}
    </>
  )
}
