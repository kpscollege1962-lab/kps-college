const { literal } = require('sequelize');
const { CampusFeeSettings, Campus, FinanceAccount } = require('../../../models');
const { usable } = require('../../finance/services/ledger.service');
const { getFeeSettings, money } = require('../utils/feeMath');

const settingsDto = (s) => ({
  lateFineAmount: money(s.late_fine_amount),
  fineGraceDays: s.fine_grace_days ?? 0,
  bankName: s.bank_name ?? '',
  bankAccountTitle: s.bank_account_title ?? '',
  bankAccountNo: s.bank_account_no ?? '',
  challanNote: s.challan_note ?? '',
});

// Settings plus the campus's name / address / phone (printed on challans and receipts). The bank
// printed on challans is the campus's default bank account in Cash & bank (the old fee-settings
// bank fields only when there is no bank account yet).
const readFeeSettings = async (campusId) => {
  const [settings, campus, accounts] = await Promise.all([
    getFeeSettings(campusId),
    Campus.findByPk(campusId, { attributes: ['id', 'name', 'address', 'phone'] }),
    FinanceAccount.findAll({ where: { ...usable(campusId), type: 'bank', is_active: true }, order: [[literal('campus_id IS NULL'), 'ASC'], ['is_default', 'DESC'], ['id', 'ASC']] }),
  ]);
  const dto = settingsDto(settings);
  // Banks printed on challans: the accounts marked "print on fee challans" in Cash & bank (one or
  // several); none marked = the default bank account.
  const marked = accounts.filter((a) => a.on_challan);
  const printed = marked.length ? marked : accounts.slice(0, 1);
  dto.banks = printed.map((a) => ({ bankName: a.bank_name || a.name || '', accountTitle: a.bank_name ? a.name : '', accountNo: a.account_no ?? '' }));
  if (dto.banks.length) {
    dto.bankName = dto.banks[0].bankName;
    dto.bankAccountTitle = dto.banks[0].accountTitle;
    dto.bankAccountNo = dto.banks[0].accountNo;
  } else if (dto.bankName) {
    dto.banks = [{ bankName: dto.bankName, accountTitle: dto.bankAccountTitle, accountNo: dto.bankAccountNo }];
  }
  return {
    ...dto,
    campus: campus ? { id: campus.id, name: campus.name, address: campus.address ?? '', phone: campus.phone ?? '' } : null,
  };
};

const saveFeeSettings = async (campusId, data) => {
  const values = {
    late_fine_amount: money(data.lateFineAmount),
    fine_grace_days: Number(data.fineGraceDays ?? 0),
    // bank fields are kept only when sent (the bank is now set in Cash & bank)
    ...(data.bankName !== undefined ? { bank_name: data.bankName?.trim() || null } : {}),
    ...(data.bankAccountTitle !== undefined ? { bank_account_title: data.bankAccountTitle?.trim() || null } : {}),
    ...(data.bankAccountNo !== undefined ? { bank_account_no: data.bankAccountNo?.trim() || null } : {}),
    challan_note: data.challanNote?.trim() || null,
  };
  const [row] = await CampusFeeSettings.findOrCreate({ where: { campus_id: campusId }, defaults: values });
  await row.update(values);
  return settingsDto(row);
};

module.exports = { readFeeSettings, saveFeeSettings, settingsDto };
