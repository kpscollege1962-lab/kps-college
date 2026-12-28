import { Fragment } from 'react'
import { scriptLang, SCRIPT_FONTS } from '@/lib/scriptFonts'
import { plainOrdinal } from '@/lib/classOrdinal'

const ARABIC = '\\u0600-\\u06FF\\u0750-\\u077F\\u08A0-\\u08FF\\uFB50-\\uFDFF\\uFE70-\\uFEFF'
const URDU_RUN = new RegExp(`([${ARABIC}]+(?:[\\s\\u200c\\u200d]+[${ARABIC}]+)*)`)
const LEADING_ORDINAL = /^(\d+)(st|nd|rd|th)(?=\s|$)/
// a class name the server sends as "3ʳᵈ" (Unicode superscript) is drawn as 3<sup>rd</sup> here
const SUP_ORDINAL_PIECE = /(\d+[ˢᵗⁿᵈʳʰ]{2})/
const SUP_SPLIT = /^(\d+)([ˢᵗⁿᵈʳʰ]{2})$/
// Name titles stay "Mr." / "Miss" even where the text is shown in CAPITALS (CSS uppercase).
const NAME_TITLE = /(\b(?:Mr\.|Mrs\.|Ms\.|Miss)(?=\s))/

const withOrdinals = (text) =>
  text.split(SUP_ORDINAL_PIECE).map((piece, k) => {
    const m = k % 2 === 1 ? SUP_SPLIT.exec(piece) : null
    return m
      ? <span key={k} className="whitespace-nowrap">{m[1]}<sup className="normal-case">{plainOrdinal(piece).slice(m[1].length)}</sup></span>
      : <Fragment key={k}>{piece}</Fragment>
  })

const withNameTitles = (text) =>
  text.split(NAME_TITLE).map((piece, j) =>
    j % 2 === 1 ? <span key={j} className="normal-case">{piece}</span> : <Fragment key={j}>{withOrdinals(piece)}</Fragment>
  )

export default function RichText({ text, ordinal = false }) {
  const value = String(text ?? '')
  const match = ordinal ? LEADING_ORDINAL.exec(value) : null
  const rest = match ? value.slice(match[0].length) : value
  const parts = rest.split(URDU_RUN)

  return (
    <>
      {/* one inline piece, so "3rd" stays together inside flex rows (dropdown items) */}
      {match && <span className="whitespace-nowrap">{match[1]}<sup className="normal-case">{match[2]}</sup></span>}
      {parts.map((part, i) => {
        if (!part) return null
        if (i % 2 === 1) {
          // Urdu / Pashto / Arabic: each in its own font (lib/scriptFonts.js)
          const lang = scriptLang(part)
          const f = SCRIPT_FONTS[lang]
          return <span key={i} lang={lang} style={{ fontFamily: f.css, lineHeight: f.lineHeight }}>{part}</span>
        }
        return <Fragment key={i}>{withNameTitles(part)}</Fragment>
      })}
    </>
  )
}