// Cards & certificates: what a template is.
// Issued kinds are issued to people (codes, My cards). Printout kinds are designs for a printout
// made elsewhere in the software (admit cards, DMCs, fee cards, roll number slips, fee challans,
// receipts, payslips, fee clearance slips, answer sheet covers, date sheets): the campus chooses
// which design each printout uses (card_template_uses); they are never issued.
const ISSUED_KINDS = ['id_card', 'certificate', 'other'];
const PRINTOUT_KINDS = [
  'admit_card', 'result_card', 'fee_card', 'roll_slip',
  'fee_challan', 'fee_receipt', 'payslip', 'clearance_slip', 'answer_cover', 'date_sheet',
];
// printouts about a staff member (the rest are about a student)
const STAFF_PRINTOUTS = ['payslip'];
// The school's own documents (any form / letter / slip the office needs: admission form, bonafide
// letter, library card …): added and designed on the Printouts tab, printed there for chosen
// students or staff with their details; never issued (no card number, nothing kept).
const DOCUMENT_KINDS = ['document'];
const TEMPLATE_KINDS = [...ISSUED_KINDS, ...PRINTOUT_KINDS, ...DOCUMENT_KINDS];

module.exports = { ISSUED_KINDS, PRINTOUT_KINDS, STAFF_PRINTOUTS, DOCUMENT_KINDS, TEMPLATE_KINDS };
