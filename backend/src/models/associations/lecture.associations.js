// Lecture → Course content, whiteboards and the lecture log.
module.exports = (db) => {
  const {
    CourseMaterial, CourseMaterialChapter, LectureBoard, LectureBoardPage, LectureLog,
    ClassGroup, Section, Subject, Staff, User, CourseChapter, SyllabusPlan, SyllabusPlanItem,
  } = db;
  CourseMaterial.belongsTo(ClassGroup, { foreignKey: 'class_group_id', as: 'classGroup' });
  CourseMaterial.belongsTo(Subject, { foreignKey: 'subject_id', as: 'subject' });
  CourseMaterial.belongsTo(Staff, { foreignKey: 'staff_id', as: 'staff' });
  CourseMaterial.belongsTo(User, { foreignKey: 'uploaded_by', as: 'uploader' });
  CourseMaterial.hasMany(CourseMaterialChapter, { foreignKey: 'material_id', as: 'chapters' });
  CourseMaterialChapter.belongsTo(CourseMaterial, { foreignKey: 'material_id', as: 'material' });
  CourseMaterialChapter.belongsTo(CourseChapter, { foreignKey: 'course_chapter_id', as: 'bookChapter' });

  LectureBoard.belongsTo(CourseMaterial, { foreignKey: 'material_id', as: 'material' });
  LectureBoard.belongsTo(ClassGroup, { foreignKey: 'class_group_id', as: 'classGroup' });
  LectureBoard.belongsTo(Subject, { foreignKey: 'subject_id', as: 'subject' });
  LectureBoard.hasMany(LectureBoardPage, { foreignKey: 'board_id', as: 'pages' });

  LectureLog.belongsTo(ClassGroup, { foreignKey: 'class_group_id', as: 'classGroup' });
  LectureLog.belongsTo(Section, { foreignKey: 'section_id', as: 'section' });
  LectureLog.belongsTo(Subject, { foreignKey: 'subject_id', as: 'subject' });
  LectureLog.belongsTo(Staff, { foreignKey: 'staff_id', as: 'staff' });
  LectureLog.belongsTo(CourseMaterial, { foreignKey: 'material_id', as: 'material' });
  LectureLog.belongsTo(CourseMaterialChapter, { foreignKey: 'chapter_id', as: 'chapter' });

  SyllabusPlan.belongsTo(ClassGroup, { foreignKey: 'class_group_id', as: 'classGroup' });
  SyllabusPlan.belongsTo(Subject, { foreignKey: 'subject_id', as: 'subject' });
  SyllabusPlan.hasMany(SyllabusPlanItem, { foreignKey: 'plan_id', as: 'items' });
  SyllabusPlanItem.belongsTo(SyllabusPlan, { foreignKey: 'plan_id', as: 'plan' });
  SyllabusPlanItem.belongsTo(CourseChapter, { foreignKey: 'course_chapter_id', as: 'bookChapter' });
};
