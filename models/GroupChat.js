const mongoose = require("mongoose");

const groupMessageSchema = new mongoose.Schema({
  sender: { type: String, required: true },
  senderRole: { type: String, enum: ["admin","hr","employee"], required: true },
  content: { type: String, required: true, trim: true, maxlength: 3000 },
  isDeleted: { type: Boolean, default: false },
  reactions: [{
    user: String,
    emoji: { type: String, default: "👍" },
  }],
  replyTo: {
    sender: String,
    content: String,
  },
  createdAt: { type: Date, default: Date.now },
}, { _id: true });

const groupChatSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    type: {
      type: String,
      enum: ["all_employees", "department", "all_users", "custom"],
      default: "all_employees",
    },
    departmentCode: { type: String, default: null },
    members: [{ type: String, lowercase: true }],
    admins: [{ type: String, lowercase: true }],
    createdBy: { type: String, required: true },
    messages: [groupMessageSchema],
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

groupChatSchema.index({ type: 1 });
groupChatSchema.index({ members: 1 });

module.exports = mongoose.models.GroupChat ||
  mongoose.model("GroupChat", groupChatSchema);