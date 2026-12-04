// Bank account(s) printed on a challan: the accounts ticked "Print on fee challans" in
// Cash & bank (settings.banks), else the single legacy bank line.
export default function ChallanBanks({ settings }) {
  const banks = settings?.banks?.length
    ? settings.banks
    : (settings?.bankName || settings?.bankAccountNo)
      ? [{ bankName: settings.bankName, accountTitle: settings.bankAccountTitle, accountNo: settings.bankAccountNo }]
      : []
  if (!banks.length) return null
  return (
    <div className="mb-1">
      {banks.map((b, i) => (
        <p key={i}>
          <b>{banks.length > 1 ? `Bank ${i + 1}:` : 'Bank:'}</b> {b.bankName}{b.accountTitle ? `, ${b.accountTitle}` : ''}
          {b.accountNo ? <> · <b>A/C</b> {b.accountNo}</> : null}
        </p>
      ))}
    </div>
  )
}
