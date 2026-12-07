// Cards & certificates: what a template is.
// Issued kinds are issued to people (codes, My cards). Printout kinds are designs for a printout
// made elsewhere in the software (admit cards, DMCs, fee cards, roll number slips): the campus
// chooses which design each printout uses (card_template_uses); they are never issued.
const ISSUED_KINDS = ['id_card', 'certificate', 'other'];
const PRINTOUT_KINDS = ['admit_card', 'result_card', 'fee_card', 'roll_slip'];
const TEMPLATE_KINDS = [...ISSUED_KINDS, ...PRINTOUT_KINDS];

module.exports = { ISSUED_KINDS, PRINTOUT_KINDS, TEMPLATE_KINDS };
