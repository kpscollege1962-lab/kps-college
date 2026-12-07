// Cards & certificates: templates, issues, one item per person.
module.exports = ({ CardTemplate, CardIssue, CardIssueItem, CardTemplateUse, Campus, User, Student, Staff }) => {
  CardTemplate.belongsTo(Campus, { foreignKey: 'campus_id', as: 'campus' });
  CardTemplate.belongsTo(User, { foreignKey: 'updated_by', as: 'editor' });
  CardIssue.belongsTo(Campus, { foreignKey: 'campus_id', as: 'campus' });
  CardIssue.belongsTo(CardTemplate, { foreignKey: 'template_id', as: 'template' });
  CardIssue.belongsTo(User, { foreignKey: 'issued_by', as: 'issuer' });
  CardIssue.hasMany(CardIssueItem, { foreignKey: 'issue_id', as: 'items' });
  CardIssueItem.belongsTo(CardIssue, { foreignKey: 'issue_id', as: 'issue' });
  CardIssueItem.belongsTo(Student, { foreignKey: 'student_id', as: 'student' });
  CardIssueItem.belongsTo(Staff, { foreignKey: 'staff_id', as: 'staff' });
  CardTemplateUse.belongsTo(CardTemplate, { foreignKey: 'template_id', as: 'template' });
  CardTemplateUse.belongsTo(Campus, { foreignKey: 'campus_id', as: 'campus' });
};
