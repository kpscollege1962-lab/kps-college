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
    // what the subject is for (step 33): 'both' = timetable and exams, 'timetable' = taught only
    // (Drill, A.B.L…), 'exam' = an exam paper only (English Grammar, General Viva…)
    used_for: {
      type: DataTypes.ENUM('both', 'timetable', 'exam'),
      allowNull: false,
      defaultValue: 'both',
    },
    // an exam paper split from a timetable subject (English Grammar from English Textbook): the
    // parent's teacher of a class + section enters its marks. NULL = the exam office does.
    parent_subject_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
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
