const mongoose = require("mongoose");

const reactionSchema = new mongoose.Schema({
  user: { type: String, required: true },
  type: { type: String, enum: ["like", "unlike"], default: "like" },
  createdAt: { type: Date, default: Date.now },
}, { _id: false });

const messageSchema = new mongoose.Schema(
  {
    sender: { type: String, required: true, trim: true, lowercase: true },
    senderRole: { type: String, enum: ["admin", "hr", "employee"], required: true },
    receiver: { type: String, required: true, trim: true, lowercase: true },
    receiverRole: { type: String, enum: ["admin", "hr", "employee"], required: true },
    content: { type: String, required: true, trim: true, maxlength: 5000 },
    originalContent: { type: String, default: null },
    isEdited: { type: Boolean, default: false },
    editedAt: { type: Date, default: null },
    read: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
    replyTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },
    replyPreview: {
      sender: String,
      content: String,
    },
    reactions: [reactionSchema],
    isPinned: { type: Boolean, default: false },
    pinnedBy: { type: String, default: null },
    pinnedAt: { type: Date, default: null },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

messageSchema.index({ sender: 1, receiver: 1, createdAt: -1 });
messageSchema.index({ receiver: 1, read: 1 });
messageSchema.index({ isPinned: 1, sender: 1, receiver: 1 });

module.exports = mongoose.models.Message ||
  mongoose.model("Message", messageSchema);