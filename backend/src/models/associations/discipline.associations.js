// Discipline (Chief Proctor): rules, records on student / staff profiles, discipline clearance (SLC).
module.exports = (db) => {
  db.DisciplineRule.belongsTo(db.Campus, { foreignKey: 'campus_id', as: 'campus' });
  db.DisciplineRule.belongsTo(db.User, { foreignKey: 'created_by', as: 'createdByUser' });
  db.DisciplineRule.belongsTo(db.User, { foreignKey: 'updated_by', as: 'updatedByUser' });

  db.DisciplineRecord.belongsTo(db.Campus, { foreignKey: 'campus_id', as: 'campus' });
  db.DisciplineRecord.belongsTo(db.Student, { foreignKey: 'student_id', as: 'student' });
  db.DisciplineRecord.belongsTo(db.Enrollment, { foreignKey: 'enrollment_id', as: 'enrollment' });
  db.DisciplineRecord.belongsTo(db.Staff, { foreignKey: 'staff_id', as: 'staff' });
  db.DisciplineRecord.belongsTo(db.DisciplineRule, { foreignKey: 'rule_id', as: 'rule' });
  db.DisciplineRecord.belongsTo(db.User, { foreignKey: 'created_by', as: 'createdByUser' });

  db.DisciplineClearance.belongsTo(db.Campus, { foreignKey: 'campus_id', as: 'campus' });
  db.DisciplineClearance.belongsTo(db.Student, { foreignKey: 'student_id', as: 'student' });
  db.DisciplineClearance.belongsTo(db.Enrollment, { foreignKey: 'enrollment_id', as: 'enrollment' });
  db.DisciplineClearance.belongsTo(db.User, { foreignKey: 'closed_by', as: 'closedByUser' });
  db.DisciplineClearance.belongsTo(db.User, { foreignKey: 'reopened_by', as: 'reopenedByUser' });
};
