// Enrollment statuses and the school's session rules (user, 27 Dec 2026):
// - a student has an enrollment in every session studied; only ONE of them is active at a time;
// - fees and exams belong to the ENROLLMENT (a 2026 exam / fee keeps working on the 2026
//   enrollment after the student is promoted);
// - before promotion everything about the student belongs to the old session, after it to the new.
//
// active      attending now
// completed   moved on to the next session by Promotion (the record of this session)
// passed_out  finished the school's last class (Promotion)
// withdrawn   Left school       transferred  Transferred
const ACTIVE = 'active';
// sat the whole session: results, DMCs, award lists, signatures, progress of that session's exams
const STUDIED_SESSION = ['active', 'completed', 'passed_out'];
// left the school (fee clearance, SLC)
const LEFT = ['withdrawn', 'transferred', 'passed_out'];

module.exports = { ACTIVE, STUDIED_SESSION, LEFT };
