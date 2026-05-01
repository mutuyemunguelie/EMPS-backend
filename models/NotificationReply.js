const mongoose = require("mongoose");

const notificationReplySchema = new mongoose.Schema(
  {
    notificationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Notification",
      required: true,
    },
    author: {
      type: String,
      required: true,
      trim: true,
    },
    authorRole: {
      type: String,
      enum: ["admin", "hr", "employee"],
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    reactions: [
      {
        user: String,
        emoji: {
          type: String,
          default: "👍",
        },
      },
    ],
  },
  { timestamps: true }
);

notificationReplySchema.index({ notificationId: 1, createdAt: 1 });

module.exports = mongoose.models.NotificationReply ||
  mongoose.model("NotificationReply", notificationReplySchema);