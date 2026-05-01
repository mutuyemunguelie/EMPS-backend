const mongoose = require("mongoose");

const permissionRequestSchema = new mongoose.Schema(
  {
    requestedBy: { type: String, required: true, trim: true },
    requestedByRole: { type: String, enum: ["hr", "employee"], required: true },
    type: {
      type: String,
      enum: [
        "delete_user",
        "role_change",
        "view_other_depts",
        "cross_dept_chat",
        "view_all_employees",
      ],
      required: true,
    },
    targetUser: { type: String, default: null },
    details: { type: String, default: null },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    reviewedBy: { type: String, default: null },
    reviewNote: { type: String, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.models.PermissionRequest ||
  mongoose.model("PermissionRequest", permissionRequestSchema);