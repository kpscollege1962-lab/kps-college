const { Op } = require('sequelize');
const { Student, StudentContact, StudentRegisterEntry, ClassGroup, Section, Enrollment, Campus, sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { createEnrollment } = require('../../enrollments/services/enrollments.service');
const { upsertRegisterEntry } = require('./registerEntries.service');
const { ACTIVE, STUDIED_SESSION } = require('../../../utils/enrollmentStatus');
const { movedOn, whereNow } = require('../../fees/utils/movedOn');

// ── List ───────────────────────────────────────────────────────────────────────

// General search (user, Dec 2026: "search anything, e.g. the guardian CNIC"): every word typed must
// match SOME detail of the student: name, GR No, father name / CNIC / occupation / email, B-Form,
// phone, email, address, domicile, religion, nationality, a contact (guardian) name / relation /
// phone, a register admission no, or a linked guardian account. CNIC / B-Form / phone numbers
// match with or without dashes and spaces. `alias` = the Student table's alias in the query.
const TEXT_FIELDS = ['full_name', 'gr_no', 'father_name', 'father_cnic', 'father_occupation', 'father_email',
  'b_form_no', 'phone', 'email', 'address', 'domicile_district', 'religion', 'nationality'];
const NUMBER_FIELDS = ['father_cnic', 'b_form_no', 'phone'];
const bare = (expr) => `REPLACE(REPLACE(REPLACE(${expr}, '-', ''), ' ', ''), '+', '')`;
const wordWhere = (word, alias) => {
  const like = `%${word}%`;
  const q = sequelize.escape(like);
  const digits = word.replace(/[^0-9]/g, '');
  const d = digits.length >= 3 ? sequelize.escape(`%${digits}%`) : null;
  const ors = TEXT_FIELDS.map((f) => ({ [f]: { [Op.like]: like } }));
  if (d) {
    for (const f of NUMBER_FIELDS) {
      ors.push(sequelize.where(sequelize.literal(bare(`\`${alias}\`.\`${f}\``)), { [Op.like]: `%${digits}%` }));
    }
  }
  const sub = [
    `SELECT student_id FROM student_contacts WHERE name LIKE ${q} OR label LIKE ${q}${d ? ` OR ${bare('phone')} LIKE ${d}` : ''}`,
    `SELECT student_id FROM student_register_entries WHERE admission_no LIKE ${q}`,
    `SELECT gs.student_id FROM guardian_students gs JOIN guardians g ON g.id = gs.guardian_id
      WHERE CONCAT_WS(' ', g.first_name, g.last_name) LIKE ${q} OR g.email LIKE ${q}${d ? ` OR ${bare('g.phone')} LIKE ${d}` : ''}`,
  ];
  for (const x of sub) ors.push({ id: { [Op.in]: sequelize.literal(`(${x})`) } });
  return { [Op.or]: ors };
};
const searchWhere = (search, alias) => {
  const words = String(search ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 6);
  return words.length ? { [Op.and]: words.map((w) => wordWhere(w, alias)) } : undefined;
};

// Students' profile list. view:
//   'current'  (default) = students with an ACTIVE enrollment in the session (and campus), with
//              their current class; filters academicLevel → classGroupId → sectionId. Ordered by
//              class, section, class no.
//   'register' = every student by the admission registers: registerLevel = only the students in
//              that register (with its admission no / class of admission / entry date).
const listStudents = async ({ view = 'register', search, registerLevel, sessionId, campusId, academicLevel, classGroupId, sectionId, page = 1, limit = 20 }) => {
  if (view === 'current') return listCurrentStudents({ search, sessionId, campusId, academicLevel, classGroupId, sectionId, page, limit });
  const where = {};

  if (search) Object.assign(where, searchWhere(search, 'Student'));

  const offset = (page - 1) * limit;

  const { count, rows } = await Student.findAndCountAll({
    where,
    include: [
      {
        model: StudentContact,
        as: 'contacts',
        required: false,
      },
      {
        model: StudentRegisterEntry,
        as: 'registerEntries',
        attributes: ['id', 'register_level', 'admission_no', 'class_of_admission', 'entry_date'],
        ...(registerLevel ? { where: { register_level: registerLevel }, required: true } : { required: false }),
      },
      // one campus asked for (always for campus roles): only students ever enrolled at that campus
      ...(campusId ? [{ model: Enrollment, as: 'enrollments', attributes: [], where: { campus_id: campusId }, required: true }] : []),
    ],
    order: [
      ['admission_date', 'DESC'],
      ['id', 'ASC'],
    ],
    distinct: true,
    limit,
    offset,
  });

  return { data: rows, total: count, page, limit };
};

// A session's students = everybody who studied in it: attending now, promoted since ("Session
// completed", `current.now` = where the student is today) or passed out. The old session keeps its
// full list after the promotion (user, 2 Jan 2027). Without a session: only who attends now.
const listCurrentStudents = async ({ search, sessionId, campusId, academicLevel, classGroupId, sectionId, page, limit }) => {
  const where = { status: sessionId ? STUDIED_SESSION : ACTIVE };
  if (sessionId) where.session_id = sessionId;
  if (campusId) where.campus_id = campusId;
  if (classGroupId) where.class_group_id = classGroupId;
  if (sectionId) where.section_id = sectionId;
  const studentWhere = search ? searchWhere(search, 'student') : undefined;
  // page of enrollments first (only belongs-to joins), then the students with their contacts
  const { count, rows } = await Enrollment.findAndCountAll({
    where,
    attributes: ['id', 'student_id', 'class_no', 'class_group_id', 'section_id', 'campus_id', 'status'],
    include: [
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level', 'academic_level'], required: true, ...(academicLevel ? { where: { academic_level: academicLevel } } : {}) },
      { model: Section, as: 'section', attributes: ['id', 'name'], required: false },
      { model: Student, as: 'student', attributes: ['id'], required: true, ...(studentWhere ? { where: studentWhere } : {}) },
    ],
    order: [[{ model: ClassGroup, as: 'classGroup' }, 'level', 'ASC'], [{ model: ClassGroup, as: 'classGroup' }, 'name', 'ASC'],
      [{ model: Section, as: 'section' }, 'name', 'ASC'], ['class_no', 'ASC'], ['id', 'ASC']],
    limit,
    offset: (page - 1) * limit,
  });
  const students = rows.length ? await Student.findAll({
    where: { id: rows.map((e) => e.student_id) },
    include: [{ model: StudentContact, as: 'contacts', required: false }],
  }) : [];
  const byId = new Map(students.map((s) => [s.id, s]));
  // the campus of each row (both campuses listed together for Super Admin / School Admin)
  const campusNames = new Map((await Campus.findAll({ attributes: ['id', 'name'], raw: true })).map((c) => [c.id, c.name]));
  const moved = await movedOn(rows);
  const data = rows.map((e) => {
    const s = byId.get(e.student_id);
    if (!s) return null;
    return {
      ...s.toJSON(),
      current: {
        enrollmentId: e.id,
        classGroupId: e.class_group_id,
        className: e.classGroup?.name ?? null,
        academicLevel: e.classGroup?.academic_level ?? null,
        sectionName: e.section?.name ?? null,
        classNo: e.class_no,
        campusId: e.campus_id,
        campusName: campusNames.get(e.campus_id) ?? null,
        status: e.status,
        now: moved.has(e.id) ? whereNow(moved.get(e.id)) : null,
      },
    };
  }).filter(Boolean);
  return { data, total: count, page, limit };
};

// ── Get one ────────────────────────────────────────────────────────────────────

const getStudentById = async (studentId) => {
  const student = await Student.findByPk(studentId, {
    include: [
      {
        model: StudentContact,
        as: 'contacts',
        separate: false,
      },
    ],
    order: [
      [{ model: StudentContact, as: 'contacts' }, 'is_primary', 'DESC'],
      [{ model: StudentContact, as: 'contacts' }, 'id', 'ASC'],
    ],
  });
  if (!student) throw new ApiError(404, 'Student not found');
  return student;
};

// ── Create ─────────────────────────────────────────────────────────────────────

const createStudent = async (data) => {
  const {
    gr_no, full_name, gender, date_of_birth,
    b_form_no, religion, nationality, blood_group,
    address, admission_date,
    father_name, father_cnic, father_occupation, domicile_district, email, father_email, phone,
    contacts, classGroupId, sectionId, admission_no,
    campusId, sessionId,
  } = data;

  if (!campusId) throw new ApiError(422, 'Campus is required');
  if (!sessionId) throw new ApiError(422, 'Session is required');

  const student = await sequelize.transaction(async (t) => {
    const admissionDuplicate = await Student.findOne({ where: { gr_no }, transaction: t });
    if (admissionDuplicate) {
      throw new ApiError(409, 'A student with this GR number already exists');
    }

    if (b_form_no) {
      const bFormDuplicate = await Student.findOne({ where: { b_form_no }, transaction: t });
      if (bFormDuplicate) {
        throw new ApiError(409, 'A student with this B-Form number already exists');
      }
    }

    const newStudent = await Student.create({
      gr_no,
      full_name,
      gender: gender || null,
      date_of_birth: date_of_birth || null,
      b_form_no: b_form_no || null,
      religion: religion || null,
      nationality: nationality || null,
      blood_group: blood_group || null,
      address: address || null,
      admission_date: admission_date || null,
      father_name,
      father_cnic: father_cnic || null,
      father_occupation: father_occupation || null,
      domicile_district: domicile_district || null,
      email: email || null,
      father_email: father_email || null,
      phone: phone || null,
    }, { transaction: t });

    if (contacts && contacts.length > 0) {
      await StudentContact.bulkCreate(
        contacts.map((c) => ({
          student_id: newStudent.id,
          name: c.name || null,
          label: c.label,
          phone: c.phone,
          is_primary: c.is_primary ?? 0,
        })),
        { transaction: t }
      );
    }

    await createEnrollment(
      {
        campusId: parseInt(campusId),
        sessionId: parseInt(sessionId),
        studentId: newStudent.id,
        classGroupId: parseInt(classGroupId),
        ...(sectionId !== undefined && sectionId !== null ? { sectionId: parseInt(sectionId) } : {}),
      },
      t
    );

    if (admission_no) {
      const classGroup = await ClassGroup.findByPk(parseInt(classGroupId), {
        attributes: ['academic_level'],
        transaction: t,
      });
      if (!classGroup) throw new ApiError(404, 'Class not found');
      await upsertRegisterEntry(newStudent.id, classGroup.academic_level, { admission_no }, t);
    }

    return newStudent;
  });

  return getStudentById(student.id);
};

// ── Update ─────────────────────────────────────────────────────────────────────

const updateStudent = async (studentId, data) => {
  await sequelize.transaction(async (t) => {
    const student = await Student.findByPk(studentId, { transaction: t });
    if (!student) throw new ApiError(404, 'Student not found');

    if (data.gr_no !== undefined) {
      const grNoDuplicate = await Student.findOne({
        where: { gr_no: data.gr_no, id: { [Op.ne]: studentId } },
        transaction: t,
      });
      if (grNoDuplicate) {
        throw new ApiError(409, 'A student with this GR number already exists');
      }
    }

    if (data.b_form_no !== undefined && data.b_form_no !== null && data.b_form_no !== '') {
      const bFormDuplicate = await Student.findOne({
        where: { b_form_no: data.b_form_no, id: { [Op.ne]: studentId } },
        transaction: t,
      });
      if (bFormDuplicate) {
        throw new ApiError(409, 'A student with this B-Form number already exists');
      }
    }

    await student.update({
      ...(data.gr_no !== undefined && { gr_no: data.gr_no }),
      ...(data.full_name !== undefined && { full_name: data.full_name }),
      ...(data.gender !== undefined && { gender: data.gender }),
      ...(data.date_of_birth !== undefined && { date_of_birth: data.date_of_birth }),
      ...(data.b_form_no !== undefined && { b_form_no: data.b_form_no }),
      ...(data.religion !== undefined && { religion: data.religion }),
      ...(data.nationality !== undefined && { nationality: data.nationality }),
      ...(data.blood_group !== undefined && { blood_group: data.blood_group }),
      ...(data.address !== undefined && { address: data.address }),
      ...(data.admission_date !== undefined && { admission_date: data.admission_date }),
      ...(data.father_name !== undefined && { father_name: data.father_name }),
      ...(data.father_cnic !== undefined && { father_cnic: data.father_cnic }),
      ...(data.father_occupation !== undefined && { father_occupation: data.father_occupation }),
      ...(data.domicile_district !== undefined && { domicile_district: data.domicile_district }),
      ...(data.email !== undefined && { email: data.email || null }),
      ...(data.father_email !== undefined && { father_email: data.father_email || null }),
      ...(data.phone !== undefined && { phone: data.phone || null }),
    }, { transaction: t });

    if (data.contacts !== undefined) {
      await StudentContact.destroy({ where: { student_id: studentId }, transaction: t });
      if (data.contacts.length > 0) {
        await StudentContact.bulkCreate(
          data.contacts.map((c) => ({
            student_id: studentId,
            name: c.name || null,
            label: c.label,
            phone: c.phone,
            is_primary: c.is_primary ?? 0,
          })),
          { transaction: t }
        );
      }
    }
  });

  return getStudentById(studentId);
};

module.exports = { listStudents, getStudentById, createStudent, updateStudent };
