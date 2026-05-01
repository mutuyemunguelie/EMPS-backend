const mongoose = require("mongoose");

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    content: { type: String, required: true, trim: true, maxlength: 5000 },
    postedBy: { type: String, required: true, trim: true },
    postedByRole: { type: String, enum: ["admin", "hr"], required: true },
    target: { type: String, enum: ["all", "hr", "employee"], default: "all" },
    priority: {
      type: String,
      enum: ["normal", "important", "urgent"],
      default: "normal",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.models.Announcement ||
  mongoose.model("Announcement", announcementSchema);