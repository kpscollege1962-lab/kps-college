// Text of the public website before the Super Admin changes it (Website → Page content).
// A saved section is merged over these, field by field, so a new field added here shows at once.
// Empty text hides its block on the website (for example no principal's message = no block).

const DEFAULTS = {
  general: {
    schoolName: 'Khyber Public School And College',
    shortName: 'KPS',
    tagline: 'Knowledge, discipline and character',
    heroTitle: 'Khyber Public School And College',
    heroText: 'A caring school in Swat where every child is known, guided and prepared for the future, with separate campuses for boys and girls.',
    established: '',
    showNumbers: true, // students, teachers and campuses counted from the portal
    highlights: [
      { title: 'Qualified teachers', text: 'Experienced, caring teachers who follow every child\'s progress.' },
      { title: 'Regular assessment', text: 'Homework, class tests and term examinations with clear result cards.' },
      { title: 'Separate campuses', text: 'Dedicated Male and Female campuses with a safe, disciplined environment.' },
      { title: 'Parents kept informed', text: 'Attendance, homework, fees and results are recorded in the school portal.' },
    ],
  },
  about: {
    intro: 'Khyber Public School And College (KPS) provides quality education in Swat, combining strong academics with good manners and discipline.',
    history: '',
    vision: '',
    mission: '',
    values: ['Respect', 'Honesty', 'Hard work', 'Discipline'],
  },
  principal: {
    name: '',
    designation: 'Principal',
    message: '',
    photoUrl: null,
    photoPublicId: null,
  },
  admissions: {
    intro: 'Admissions are given on merit through an entry test. Parents are welcome to visit the school office for the admission form and guidance.',
    steps: ['Collect the admission form from the school office', 'Submit the form with the documents and the test fee', 'Sit the entry test on the given date', 'Admission on merit after the result'],
    documents: ['B-Form (child registration certificate)', "Father's / guardian's CNIC copy", 'School leaving certificate (if any)', 'Recent passport-size photographs'],
  },
  contact: {
    address: 'Matta Road, Khwaza Khela, Swat',
    phones: ['0348-9021577', '0348-9021578'],
    email: 'kps.college1962@gmail.com',
    facebook: 'https://fb.com/kpscollegeswat',
    whatsapp: '',
    mapUrl: '',
    officeHours: '',
  },
  // per campus id: { description, address, phone, mapUrl, photoId (a gallery picture) }
  campuses: {},
};

const SECTIONS = Object.keys(DEFAULTS);

const merge = (section, saved) => {
  const base = DEFAULTS[section];
  const out = { ...base };
  for (const [k, v] of Object.entries(saved ?? {})) {
    if (k in base || section === 'campuses') out[k] = v;
  }
  return out;
};

module.exports = { DEFAULTS, SECTIONS, merge };
