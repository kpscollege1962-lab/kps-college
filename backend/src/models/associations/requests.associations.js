// Portal notices and students' requests (step 27).
module.exports = ({ PortalNotice, StudentRequest, Campus, ClassGroup, Section, Student, User }) => {
  PortalNotice.belongsTo(Campus, { foreignKey: 'campus_id', as: 'campus' });
  PortalNotice.belongsTo(ClassGroup, { foreignKey: 'class_group_id', as: 'classGroup', constraints: false });
  PortalNotice.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
  StudentRequest.belongsTo(Student, { foreignKey: 'student_id', as: 'student' });
  StudentRequest.belongsTo(Campus, { foreignKey: 'campus_id', as: 'campus' });
  StudentRequest.belongsTo(ClassGroup, { foreignKey: 'class_group_id', as: 'classGroup', constraints: false });
  StudentRequest.belongsTo(Section, { foreignKey: 'section_id', as: 'section', constraints: false });
  StudentRequest.belongsTo(User, { foreignKey: 'handled_by', as: 'handler' });
};
