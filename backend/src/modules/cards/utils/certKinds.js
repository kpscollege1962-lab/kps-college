// Leaving certificate (SLC) and character certificate (client, Jan 2027):
// - a student who PASSED OUT (promoted from the school's last class: 10th, or 2nd year in college)
//   gets the CHARACTER certificate, never an SLC; their fee stops (a passed-out enrollment is not
//   active, so no challan is made for it);
// - a student who leaves without completing (Left school / Transferred, or leaving now) gets the
//   SLC, never a character certificate. Issuing an SLC to a student still active at the campus marks
//   the enrollment "Left school"; the records tag them "Took SLC".
// Told apart by the title / design name, like before.
const { Op } = require('sequelize');

const SLC_RE = /leaving|\bSLC\b/i;
const CHARACTER_RE = /character/i;

const textOf = (template, title = '') => `${title ?? ''} ${template?.name ?? ''}`;
const isLeavingCert = (template, title = '') => template?.kind === 'certificate' && SLC_RE.test(textOf(template, title));
const isCharacterCert = (template, title = '') => template?.kind === 'certificate' && !isLeavingCert(template, title)
  && CHARACTER_RE.test(textOf(template, title));

// the statuses each certificate is given for (besides students still active, for the SLC)
const SLC_LEFT = ['withdrawn', 'transferred'];
const PASSED_OUT = ['passed_out'];

// Map(studentId -> { slc: {code, issuedOn, issueId} | null, character: {…} | null }): the LIVE
// (not withdrawn) leaving / character certificates of these students, newest first.
const certificatesOf = async (studentIds) => {
  const { CardIssue, CardIssueItem, CardTemplate } = require('../../../models');
  const out = new Map();
  const ids = [...new Set((studentIds ?? []).map(Number).filter(Boolean))];
  if (!ids.length) return out;
  const items = await CardIssueItem.findAll({
    where: { student_id: { [Op.in]: ids }, status: { [Op.ne]: 'withdrawn' } },
    attributes: ['id', 'student_id', 'code'],
    include: [{
      model: CardIssue, as: 'issue', required: true, attributes: ['id', 'title', 'kind', 'issue_date', 'status'],
      where: { kind: 'certificate', status: { [Op.ne]: 'withdrawn' } },
      include: [{ model: CardTemplate, as: 'template', attributes: ['id', 'name', 'kind'], required: false }],
    }],
  });
  for (const it of items) {
    const tpl = { kind: 'certificate', name: it.issue.template?.name ?? '' };
    const which = isLeavingCert(tpl, it.issue.title) ? 'slc' : isCharacterCert(tpl, it.issue.title) ? 'character' : null;
    if (!which) continue;
    const cur = out.get(it.student_id) ?? { slc: null, character: null };
    const date = String(it.issue.issue_date ?? '').slice(0, 10);
    if (!cur[which] || date > cur[which].issuedOn) cur[which] = { code: it.code, issuedOn: date, issueId: it.issue.id };
    out.set(it.student_id, cur);
  }
  return out;
};

module.exports = { SLC_RE, CHARACTER_RE, isLeavingCert, isCharacterCert, SLC_LEFT, PASSED_OUT, certificatesOf };
