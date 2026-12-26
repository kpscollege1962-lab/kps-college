const { DataTypes } = require('sequelize');

// A temporary timetable (step 59): a copy of the campus's timetable for one date or a few dates
// (emergency, short day...). Its periods / timings / slots live in the normal timetable tables with
// temp_id = this id. draft: being prepared, nobody else sees it. issued: in force on its dates
// (teachers' and students' timetables of those days), the normal timetable is not touched.
module.exports = (sequelize) => {
  return sequelize.define('TimetableTemp', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    campus_id: {
      type: DataTypes.INTEGER.UNSIGNED, allowNull: false,
      references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE',
    },
    session_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    title: { type: DataTypes.STRING(120), allowNull: false },
    reason: { type: DataTypes.STRING(500), allowNull: true },
    status: { type: DataTypes.ENUM('draft', 'issued'), allowNull: false, defaultValue: 'draft' },
    created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    issued_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    issued_at: { type: DataTypes.DATE, allowNull: true },
  }, {
    tableName: 'timetable_temps',
    timestamps: true,
  });
};
