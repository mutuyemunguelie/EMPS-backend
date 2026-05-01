const mongoose = require("mongoose");

const suggestionSchema = new mongoose.Schema(
  {
    author: { type: String, required: true, trim: true },
    authorRole: { type: String, enum: ["admin", "hr", "employee"], required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    content: { type: String, required: true, trim: true, maxlength: 3000 },
    target: { type: String, enum: ["admin", "hr", "both"], default: "admin" },
    status: {
      type: String,
      enum: ["pending", "reviewed", "accepted", "rejected"],
      default: "pending",
    },
    reviewedBy: { type: String, default: null },
    reviewNote: { type: String, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.models.Suggestion ||
  mongoose.model("Suggestion", suggestionSchema);