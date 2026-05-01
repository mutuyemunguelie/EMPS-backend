const mongoose = require("mongoose");

const activityLogSchema = new mongoose.Schema(
  {
    actor: {
      type: String,
      required: true,
      trim: true,
    },
    actorRole: {
      type: String,
      enum: ["admin", "hr", "employee"],
      required: true,
    },
    action: {
      type: String,
      required: true,
    },
    target: {
      type: String,
      default: null,
    },
    details: {
      type: String,
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    category: {
      type: String,
      enum: [
        "employee",
        "salary",
        "department",
        "user",
        "message",
        "setting",
        "permission",
        "system",
      ],
      default: "system",
    },
  },
  { timestamps: true }
);

activityLogSchema.index({ createdAt: -1 });
activityLogSchema.index({ actor: 1, createdAt: -1 });
activityLogSchema.index({ category: 1, createdAt: -1 });

module.exports = mongoose.models.ActivityLog ||
  mongoose.model("ActivityLog", activityLogSchema);