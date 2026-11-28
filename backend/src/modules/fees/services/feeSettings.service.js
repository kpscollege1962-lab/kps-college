const { CampusFeeSettings, Campus } = require('../../../models');
const { getFeeSettings, money } = require('../utils/feeMath');

const settingsDto = (s) => ({
  lateFineAmount: money(s.late_fine_amount),
  fineGraceDays: s.fine_grace_days ?? 0,
  bankName: s.bank_name ?? '',
  bankAccountTitle: s.bank_account_title ?? '',
  bankAccountNo: s.bank_account_no ?? '',
  challanNote: s.challan_note ?? '',
});

// Settings plus the campus's name / address / phone (printed on challans and receipts).
const readFeeSettings = async (campusId) => {
  const [settings, campus] = await Promise.all([
    getFeeSettings(campusId),
    Campus.findByPk(campusId, { attributes: ['id', 'name', 'address', 'phone'] }),
  ]);
  return {
    ...settingsDto(settings),
    campus: campus ? { id: campus.id, name: campus.name, address: campus.address ?? '', phone: campus.phone ?? '' } : null,
  };
};

const saveFeeSettings = async (campusId, data) => {
  const values = {
    late_fine_amount: money(data.lateFineAmount),
    fine_grace_days: Number(data.fineGraceDays ?? 0),
    bank_name: data.bankName?.trim() || null,
    bank_account_title: data.bankAccountTitle?.trim() || null,
    bank_account_no: data.bankAccountNo?.trim() || null,
    challan_note: data.challanNote?.trim() || null,
  };
  const [row] = await CampusFeeSettings.findOrCreate({ where: { campus_id: campusId }, defaults: values });
  await row.update(values);
  return settingsDto(row);
};

module.exports = { readFeeSettings, saveFeeSettings, settingsDto };
