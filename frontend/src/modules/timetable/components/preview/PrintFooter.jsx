// Bottom of a printed timetable: on the left the date line ("In force from 1 January 2027", or
// a temporary timetable's dates), on the right the campus footer with its FIRST line replaced by
// the person who signs this print (Principal, Controller of Examinations…; chosen per print on the
// preview page). signer null = the footer as typed on the campus.
export default function PrintFooter({ footerText, signer, dateLine }) {
  const lines = footerText ? String(footerText).split('\n') : []
  const text = signer ? [signer, ...lines.slice(1)].join('\n') : lines.join('\n')
  if (!text && !dateLine) return null
  return (
    <div className="mt-8 flex items-end justify-between gap-6 pt-3">
      <div className="text-xs font-medium text-foreground">{dateLine}</div>
      {text && (
        <div className="text-left text-xs font-medium leading-snug text-foreground" style={{ whiteSpace: 'pre-line' }}>
          {text}
        </div>
      )}
    </div>
  )
}
