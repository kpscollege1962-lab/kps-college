module.exports = ({ Campus, ClassGroup, Section, Subject, Staff, SubjectLevelPaper, ExamPaperTeacher,
                    TimetablePeriod, TimetablePeriodTiming, TimetableSlot, TimetableTemp, TimetableTempDay }) => {

  // Temporary timetables (step 59): their dates. Their periods / slots carry temp_id (no association:
  // 0 = the normal timetable).
  TimetableTemp.hasMany(TimetableTempDay, { foreignKey: 'temp_id', as: 'days', onDelete: 'CASCADE' });
  TimetableTempDay.belongsTo(TimetableTemp, { foreignKey: 'temp_id', as: 'temp' });

  // Campus -> Periods
  Campus.hasMany(TimetablePeriod,         { foreignKey: 'campus_id', as: 'timetablePeriods' });
  TimetablePeriod.belongsTo(Campus,       { foreignKey: 'campus_id', as: 'campus' });

  // Period -> Timings
  TimetablePeriod.hasMany(TimetablePeriodTiming,   { foreignKey: 'period_id', as: 'timings' });
  TimetablePeriodTiming.belongsTo(TimetablePeriod, { foreignKey: 'period_id', as: 'period' });

  // Period -> Slots
  TimetablePeriod.hasMany(TimetableSlot,   { foreignKey: 'period_id', as: 'slots' });
  TimetableSlot.belongsTo(TimetablePeriod, { foreignKey: 'period_id', as: 'period' });

  // ClassGroup -> Slots
  ClassGroup.hasMany(TimetableSlot,       { foreignKey: 'class_group_id', as: 'timetableSlots' });
  TimetableSlot.belongsTo(ClassGroup,     { foreignKey: 'class_group_id', as: 'classGroup' });

  // Section -> Slots
  Section.hasMany(TimetableSlot,          { foreignKey: 'section_id', as: 'timetableSlots' });
  TimetableSlot.belongsTo(Section,        { foreignKey: 'section_id', as: 'section' });

  // Subject -> Slots (two associations — subject_id_1 and subject_id_2)
  // exam papers split from a subject (step 33)
  Subject.belongsTo(Subject, { foreignKey: 'parent_subject_id', as: 'parent' });
  Subject.hasMany(Subject,   { foreignKey: 'parent_subject_id', as: 'parts' });
  // exam papers of a subject per class level + who enters their marks per section (step 39)
  Subject.hasMany(SubjectLevelPaper, { foreignKey: 'subject_id', as: 'levelPapers' });
  SubjectLevelPaper.belongsTo(Subject, { foreignKey: 'subject_id', as: 'subject' });
  SubjectLevelPaper.belongsTo(Subject, { foreignKey: 'paper_subject_id', as: 'paper' });
  ExamPaperTeacher.belongsTo(Subject, { foreignKey: 'subject_id', as: 'subject' });
  ExamPaperTeacher.belongsTo(Section, { foreignKey: 'section_id', as: 'section' });
  ExamPaperTeacher.belongsTo(Staff, { foreignKey: 'staff_id', as: 'staff' });
  Subject.hasMany(TimetableSlot,          { foreignKey: 'subject_id_1', as: 'primarySlots' });
  TimetableSlot.belongsTo(Subject,        { foreignKey: 'subject_id_1', as: 'subject1' });

  Subject.hasMany(TimetableSlot,          { foreignKey: 'subject_id_2', as: 'secondarySlots' });
  TimetableSlot.belongsTo(Subject,        { foreignKey: 'subject_id_2', as: 'subject2' });

  // Staff -> Slots (two associations — staff_id_1 and staff_id_2)
  Staff.hasMany(TimetableSlot,            { foreignKey: 'staff_id_1', as: 'primaryTimetableSlots' });
  TimetableSlot.belongsTo(Staff,          { foreignKey: 'staff_id_1', as: 'staff1' });

  Staff.hasMany(TimetableSlot,            { foreignKey: 'staff_id_2', as: 'secondaryTimetableSlots' });
  TimetableSlot.belongsTo(Staff,          { foreignKey: 'staff_id_2', as: 'staff2' });

};
