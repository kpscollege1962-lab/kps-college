const { DataTypes } = require('sequelize');

// One date a temporary timetable is for (step 59).
module.exports = (sequelize) => {
  return sequelize.define('TimetableTempDay', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    temp_id: {
      type: DataTypes.INTEGER.UNSIGNED, allowNull: false,
      references: { model: 'timetable_temps', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE',
    },
    campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    date: { type: DataTypes.DATEONLY, allowNull: false },
  }, {
    tableName: 'timetable_temp_days',
    timestamps: true,
    indexes: [{ unique: true, fields: ['temp_id', 'date'], name: 'uq_temp_day' }],
  });
};
