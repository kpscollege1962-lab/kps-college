// The heading cell above the row names of a printed timetable (Class / Section, Staff, Subject),
// cut corner to corner: "Periods →" in the top-right half, the rows' name in the bottom-left half.
// The line is a background gradient (prints, unlike a positioned element in a static table cell);
// height: 1px lets the inner box fill the 4 heading rows.
export default function CornerCell({ rowLabel, style, className = '' }) {
  return (
    <th
      rowSpan={4}
      style={{
        ...style,
        height: 1,
        backgroundImage: 'linear-gradient(to top right, transparent calc(50% - 0.6px), var(--color-border, #c4c4c4) 50%, transparent calc(50% + 0.6px))',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
      className={`timetable-corner border border-border p-0 text-xs font-semibold ${className}`}
    >
      <div className="flex h-full min-h-[64px] flex-col justify-between px-1.5 py-1">
        <span className="self-end text-[10px] font-semibold text-foreground">Periods →</span>
        <span className="self-start text-left text-[10px] font-semibold leading-tight text-foreground">{rowLabel} ↓</span>
      </div>
    </th>
  )
}
