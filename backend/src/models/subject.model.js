const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  return sequelize.define('Subject', {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    name_initials: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    category: {
      type: DataTypes.ENUM('science', 'arts', 'commerce', 'general'),
      allowNull: false,
    },
    // a paper typed on the date sheet (Viva, English Grammar…): only for exams (date sheet, award
    // lists, results); never in the Subjects list or the timetable (step 28)
    exam_only: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  }, {
    tableName: 'subjects',
    timestamps: true,
    paranoid: false,
    indexes: [
      { unique: true, fields: ['name'],          name: 'uq_subject_name'          },
      { unique: true, fields: ['name_initials'], name: 'uq_subject_name_initials' },
    ],
  });
};
