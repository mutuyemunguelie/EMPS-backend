const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      minlength: 3,
      maxlength: 30,
    },
    password: {
      type: String,
      required: true,
      minlength: 4,
      select: false,
    },
    role: {
      type: String,
      enum: ["admin", "hr", "employee"],
      default: "hr",
    },
    employeeNumber: {
      type: String,
      default: null,
      trim: true,
      uppercase: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    blockedUsers: [{ type: String, lowercase: true }],
    permissions: {
      canViewOtherDepts:    { type: Boolean, default: false },
      canViewAllEmployees:  { type: Boolean, default: false },
      canCrossDeptChat:     { type: Boolean, default: false },
    },
    lastSeen: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

userSchema.methods.matchPassword = async function (entered) {
  return await bcrypt.compare(entered, this.password);
};

module.exports = mongoose.models.User ||
  mongoose.model("User", userSchema);