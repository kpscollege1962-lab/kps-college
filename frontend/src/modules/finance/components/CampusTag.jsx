// The campus of a row when Accounts & finance shows all campuses together.
export default function CampusTag({ row }) {
  if (!row?.campusName) return null
  return <span className="ml-1.5 inline-block rounded bg-muted px-1.5 py-0 text-[10px] font-medium text-muted-foreground align-middle">{row.campusName}</span>
}
