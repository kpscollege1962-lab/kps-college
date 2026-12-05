// Bank account(s) printed on a challan: the copy stored on the challan when it was generated
// (challan.bankAccounts; [] = none), else, for older challans, the campus's current challan bank
// (settings.banks: accounts ticked "Print on fee challans" in Cash & bank), else the legacy line.
export default function ChallanBanks({ settings, challan }) {
  const banks = Array.isArray(challan?.bankAccounts)
    ? challan.bankAccounts
    : settings?.banks?.length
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
