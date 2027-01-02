const { Student } = require('../../../models');
const { listChallans } = require('../../fees/services/feeChallans.service');
const ApiError = require('../../../utils/ApiError');

// ── Resolve the logged-in user's own active enrollment ────────────────────────
// Never trusts client input for identity — always derives from req.user.id.
const getMyActiveEnrollment = async (userId) => {
  const student = await Student.findOne({ where: { user_id: userId } });
  if (!student) throw new ApiError(403, 'No student record is linked to this account');

  // the student's ONE active enrollment, in whichever session it is (two sessions may be active at
  // once: before promotion the old one, after it the new one); its session is "theirs"
  const { activeEnrollmentOf } = require('../../../utils/currentSession');
  const enrollment = await activeEnrollmentOf(student.id);
  if (!enrollment) throw new ApiError(404, 'You are not actively enrolled in the current session');

  return { student, enrollment, activeSession: enrollment.session };
};

// ── List my own fee challans (no cross-student leak) ──
// This session's, and the ones of the session(s) I was promoted from: what is still owed on them is
// paid now too (fees/utils/movedOn.js); each of those carries `fromSession`.
const listMyFeeChallans = async (userId) => {
  const { enrollment, activeSession } = await getMyActiveEnrollment(userId);

  const list = await listChallans({
    campusId: enrollment.campus_id,
    sessionId: activeSession.id,
    enrollmentId: enrollment.id,
    limit: 50,
  });
  const { olderOf } = require('../../fees/utils/movedOn');
  for (const old of (await olderOf([enrollment])).get(enrollment.id) ?? []) {
    const before = await listChallans({ campusId: old.campus_id, sessionId: old.session_id, enrollmentId: old.id, limit: 50 });
    list.data.push(...before.data.map((c) => ({ ...c, fromSession: old.session?.name ?? null })));
    list.total += before.total;
  }
  // what the printed challan needs: the campus's name / address, late fine, banks (no secrets)
  const { readFeeSettings } = require('../../fees/services/feeSettings.service');
  return { ...list, settings: await readFeeSettings(enrollment.campus_id), campusId: enrollment.campus_id };
};

// ── My fee card (a row per month of the session): printed on the fee challan + fee card design ──
const myFeeCard = async (userId) => {
  const { enrollment, activeSession } = await getMyActiveEnrollment(userId);
  const { feeCards } = require('../../fees/services/feeCards.service');
  const { olderOf } = require('../../fees/utils/movedOn');
  const r = await feeCards({ campusId: enrollment.campus_id, sessionId: activeSession.id, enrollmentId: enrollment.id });
  // the cards of the sessions before (printing an old challan shows that session's card)
  const before = [];
  for (const old of (await olderOf([enrollment])).get(enrollment.id) ?? []) {
    before.push(...(await feeCards({ campusId: old.campus_id, sessionId: old.session_id, enrollmentId: old.id })).cards);
  }
  return { card: r.cards[0] ?? null, cards: [...r.cards, ...before] };
};

module.exports = { getMyActiveEnrollment, listMyFeeChallans, myFeeCard };