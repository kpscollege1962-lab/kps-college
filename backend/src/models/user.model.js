const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  return sequelize.define('User', {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
    },
    first_name: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    last_name: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    gender: {
      type: DataTypes.ENUM('male', 'female'),
      allowNull: true,
      comment: 'Copied from the linked staff / student / guardian; gives the name its Mr. / Miss title',
    },
    username: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
    },
    email: {
      type: DataTypes.STRING(150),
      allowNull: true, // Nullable for student accounts created by admin
      unique: true,
    },
    phone: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    password_hash: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    profile_photo: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    // Settings → Appearance, the person's own look: { theme, style, palette } (step 17). NULL = default.
    appearance: {
      type: DataTypes.STRING(120),
      allowNull: true,
      get() {
        const raw = this.getDataValue('appearance');
        if (!raw) return null;
        try { return JSON.parse(raw); } catch { return null; }
      },
      set(value) {
        this.setDataValue('appearance', value ? JSON.stringify(value) : null);
      },
    },
    is_active: {
      type: DataTypes.TINYINT,
      allowNull: false,
      defaultValue: 1,
    },
    last_login_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  }, {
    tableName: 'users',
    timestamps: true,
    paranoid: true,
  });
};
