const { QueryTypes } = require('sequelize');
const { sequelize } = require('../../../models');
const { withTitle } = require('../../../utils/personTitle');

// The sibling check of a PERMANENT (sibling) fee concession. Strict on purpose, unlike the family
// challan match (families.service: guardian / phone / CNIC):
//   - the student's father CNIC must be a real 13-digit number (dummy ones such as 15602-0000000-0
//     are refused);
//   - a brother / sister = another student ACTIVELY enrolled in the session at ANY campus with the
//     same father CNIC AND exactly the same father name (only case and extra spaces are ignored);
//   - a CNIC used for different father names in the session is a record mistake: refused until the
//     student records are corrected.

const digits = (v) => String(v ?? '').replace(/\D/g, '');
const normName = (v) => String(v ?? '').replace(/^\s*(mr|miss|mrs)\.?\s+/i, '').replace(/\s+/g, ' ').trim().toUpperCase();
const isDummyCnic = (c) => /0{7}$/.test(c) || /^(\d)\1{12}$/.test(c) || c === '1234567890123';
const cnicText = (c) => (c.length === 13 ? `${c.slice(0, 5)}-${c.slice(5, 12)}-${c.slice(12)}` : c);

const CLEAN_CNIC = "REGEXP_REPLACE(IFNULL(s.father_cnic, ''), '[^0-9]', '')";

// Map studentId -> { verified, reason, message, cnic, fatherName, otherFathers, siblings[] }.
const siblingChecks = async (studentIds, sessionId) => {
  const ids = [...new Set(studentIds.map(Number))].filter(Boolean);
  const out = new Map();
  if (!ids.length) return out;
  const students = await sequelize.query(
    `SELECT s.id, s.father_name, ${CLEAN_CNIC} AS cnic FROM students s WHERE s.id IN (:ids)`,
    { replacements: { ids }, type: QueryTypes.SELECT },
  );
  const cnics = [...new Set(students.map((s) => s.cnic).filter((c) => c.length === 13 && !isDummyCnic(c)))];
  const kin = cnics.length ? await sequelize.query(
    `SELECT s.id AS student_id, s.full_name, s.gender, s.gr_no, s.father_name, ${CLEAN_CNIC} AS cnic,
            e.id AS enrollment_id, e.campus_id, c.name AS campus_name, cg.name AS class_name, sec.name AS section_name
       FROM enrollments e
       JOIN students s ON s.id = e.student_id
       JOIN campuses c ON c.id = e.campus_id
  LEFT JOIN class_groups cg ON cg.id = e.class_group_id
  LEFT JOIN sections sec ON sec.id = e.section_id
      WHERE e.session_id = :sessionId AND e.status = 'active' AND ${CLEAN_CNIC} IN (:cnics)
   ORDER BY cg.level, s.full_name`,
    { replacements: { sessionId, cnics }, type: QueryTypes.SELECT },
  ) : [];

  for (const st of students) {
    const fatherName = normName(st.father_name);
    const base = { cnic: st.cnic ? cnicText(st.cnic) : null, fatherName: st.father_name || null, otherFathers: [], siblings: [] };
    const fail = (reason, message, extra = {}) => out.set(st.id, { ...base, ...extra, verified: false, reason, message });
    if (st.cnic.length !== 13) { fail('no_cnic', 'Father CNIC is missing or not 13 digits: add it on the student record'); continue; }
    if (isDummyCnic(st.cnic)) { fail('dummy_cnic', `Father CNIC ${cnicText(st.cnic)} is not a real CNIC: correct it on the student record`); continue; }
    if (!fatherName) { fail('no_father_name', 'Father name is missing on the student record'); continue; }
    const same = kin.filter((k) => k.cnic === st.cnic);
    const otherFathers = [...new Set(same.map((k) => normName(k.father_name)).filter((n) => n && n !== fatherName))];
    const siblings = same
      .filter((k) => k.student_id !== st.id && normName(k.father_name) === fatherName)
      .map((k) => ({
        studentId: k.student_id,
        enrollmentId: k.enrollment_id,
        fullName: withTitle(k.full_name, k.gender),
        grNo: k.gr_no,
        className: k.class_name,
        sectionName: k.section_name,
        campusId: k.campus_id,
        campusName: k.campus_name,
      }));
    if (otherFathers.length) {
      fail('cnic_conflict', `This father CNIC is also on students with another father name (${otherFathers.join(', ')}): correct the student records`, { otherFathers, siblings });
      continue;
    }
    if (!siblings.length) { fail('no_sibling', 'No brother / sister with the same father CNIC and father name is studying this session (either campus)'); continue; }
    out.set(st.id, { ...base, siblings, verified: true, reason: null, message: null });
  }
  return out;
};

module.exports = { siblingChecks, normName, isDummyCnic };
