const Message = require("../models/Message");
const User = require("../models/User");
const Notification = require("../models/Notification");
const SystemSettings = require("../models/SystemSettings");

const getConversation = async (req, res, next) => {
  try {
    const { partner } = req.params;
    const me = req.user.username;

    const messages = await Message.find({
      $or: [
        { sender: me, receiver: partner },
        { sender: partner, receiver: me },
      ],
      isDeleted: false,
    }).sort({ createdAt: 1 }).limit(300);

    await Message.updateMany(
      { sender: partner, receiver: me, read: false },
      { read: true, readAt: new Date() }
    );

    const io = req.app.get("io");
    if (io) io.to(`user_${partner}`).emit("messages_read", { reader: me });

    res.json({ success: true, data: messages });
  } catch (error) { next(error); }
};

const sendMessage = async (req, res, next) => {
  try {
    const { receiver, content, receiverRole, replyTo } = req.body;
    const sender = req.user.username;
    const senderRole = req.user.role;

    if (!receiver || !content?.trim()) {
      return res.status(400).json({ success: false, message: "Receiver and content required." });
    }

    /* Check if blocked */
    const receiverUser = await User.findOne({ username: receiver.toLowerCase() });
    if (receiverUser?.blockedUsers?.includes(sender)) {
      return res.status(403).json({ success: false, message: "You are blocked by this user." });
    }

    const senderUser = await User.findOne({ username: sender.toLowerCase() });
    if (senderUser?.blockedUsers?.includes(receiver.toLowerCase())) {
      return res.status(403).json({ success: false, message: "You have blocked this user. Unblock first." });
    }

    /* Cross-dept chat check for employees */
    if (senderRole === "employee" && receiverRole === "employee") {
      const setting = await SystemSettings.findOne({ key: "cross_dept_chat_enabled" });
      if (!setting || !setting.value) {
        if (!senderUser?.permissions?.canCrossDeptChat) {
          return res.status(403).json({
            success: false,
            message: "Cross-department chat is disabled. Contact admin.",
          });
        }
      }
    }

    /* Build reply preview */
    let replyPreview = null;
    if (replyTo) {
      const original = await Message.findById(replyTo);
      if (original) {
        replyPreview = {
          sender: original.sender,
          content: original.content.substring(0, 100),
        };
      }
    }

    const msgData = {
      sender,
      senderRole,
      receiver: receiver.toLowerCase().trim(),
      receiverRole: receiverRole || "hr",
      content: content.trim(),
      originalContent: null,
      isEdited: false,
      read: false,
      readAt: null,
      replyTo: replyTo || null,
      replyPreview,
      reactions: [],
      isPinned: false,
      isDeleted: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await Message.collection.insertOne(msgData);
    const created = await Message.findById(result.insertedId);

    /* Notification */
    await Notification.collection.insertOne({
      recipient: receiver.toLowerCase().trim(),
      type: "message",
      title: `Message from ${sender}`,
      body: content.trim().substring(0, 100),
      read: false,
      metadata: { sender, messageId: result.insertedId },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const io = req.app.get("io");
    if (io) {
      io.to(`user_${receiver.toLowerCase()}`).emit("new_message", created);
      io.to(`user_${receiver.toLowerCase()}`).emit("new_notification", {
        type: "message",
        title: `Message from ${sender}`,
        body: content.trim().substring(0, 100),
      });
    }

    res.status(201).json({ success: true, data: created });
  } catch (error) { next(error); }
};

const editMessage = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { content } = req.body;
    const me = req.user.username;

    const msg = await Message.findById(id);
    if (!msg) return res.status(404).json({ success: false, message: "Not found." });
    if (msg.sender !== me) {
      return res.status(403).json({ success: false, message: "Can only edit your own messages." });
    }

    if (!msg.originalContent) msg.originalContent = msg.content;
    msg.content = content.trim();
    msg.isEdited = true;
    msg.editedAt = new Date();
    await msg.save();

    const io = req.app.get("io");
    if (io) {
      io.to(`user_${msg.receiver}`).emit("message_edited", msg);
      io.to(`user_${msg.sender}`).emit("message_edited", msg);
    }

    res.json({ success: true, data: msg });
  } catch (error) { next(error); }
};

const reactToMessage = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { type } = req.body;
    const me = req.user.username;

    const msg = await Message.findById(id);
    if (!msg) return res.status(404).json({ success: false, message: "Not found." });

    const existing = msg.reactions.findIndex((r) => r.user === me);
    if (existing > -1) {
      if (msg.reactions[existing].type === type) {
        msg.reactions.splice(existing, 1);
      } else {
        msg.reactions[existing].type = type;
      }
    } else {
      msg.reactions.push({ user: me, type: type || "like" });
    }

    await msg.save();

    const io = req.app.get("io");
    if (io) {
      io.to(`user_${msg.sender}`).emit("message_reaction", msg);
      io.to(`user_${msg.receiver}`).emit("message_reaction", msg);
    }

    res.json({ success: true, data: msg });
  } catch (error) { next(error); }
};

const pinMessage = async (req, res, next) => {
  try {
    const { id } = req.params;
    const me = req.user.username;

    const msg = await Message.findById(id);
    if (!msg) return res.status(404).json({ success: false, message: "Not found." });

    msg.isPinned = !msg.isPinned;
    msg.pinnedBy = msg.isPinned ? me : null;
    msg.pinnedAt = msg.isPinned ? new Date() : null;
    await msg.save();

    const io = req.app.get("io");
    if (io) {
      io.to(`user_${msg.sender}`).emit("message_pinned", msg);
      io.to(`user_${msg.receiver}`).emit("message_pinned", msg);
    }

    res.json({ success: true, data: msg });
  } catch (error) { next(error); }
};

const deleteMessage = async (req, res, next) => {
  try {
    const { id } = req.params;
    const me = req.user.username;

    const msg = await Message.findById(id);
    if (!msg) return res.status(404).json({ success: false, message: "Not found." });
    if (msg.sender !== me && req.user.role !== "admin") {
      return res.status(403).json({ success: false, message: "Not allowed." });
    }

    msg.isDeleted = true;
    msg.content = "[Message deleted]";
    await msg.save();

    const io = req.app.get("io");
    if (io) {
      io.to(`user_${msg.sender}`).emit("message_deleted", msg);
      io.to(`user_${msg.receiver}`).emit("message_deleted", msg);
    }

    res.json({ success: true, data: msg });
  } catch (error) { next(error); }
};

const getPinnedMessages = async (req, res, next) => {
  try {
    const { partner } = req.params;
    const me = req.user.username;

    const pinned = await Message.find({
      $or: [
        { sender: me, receiver: partner },
        { sender: partner, receiver: me },
      ],
      isPinned: true,
      isDeleted: false,
    }).sort({ pinnedAt: -1 });

    res.json({ success: true, data: pinned });
  } catch (error) { next(error); }
};

const getChatPartners = async (req, res, next) => {
  try {
    const me = req.user.username;

    const partners = await Message.aggregate([
      {
        $match: {
          $or: [{ sender: me }, { receiver: me }],
          isDeleted: false,
        },
      },
      {
        $group: {
          _id: { $cond: [{ $eq: ["$sender", me] }, "$receiver", "$sender"] },
          lastMessage: { $last: "$content" },
          lastTime: { $last: "$createdAt" },
          unread: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ["$receiver", me] }, { $eq: ["$read", false] }] },
                1, 0,
              ],
            },
          },
        },
      },
      { $sort: { lastTime: -1 } },
    ]);

    res.json({ success: true, data: partners });
  } catch (error) { next(error); }
};

const markRead = async (req, res, next) => {
  try {
    const { partner } = req.params;
    const me = req.user.username;

    await Message.updateMany(
      { sender: partner, receiver: me, read: false },
      { read: true, readAt: new Date() }
    );

    const io = req.app.get("io");
    if (io) io.to(`user_${partner}`).emit("messages_read", { reader: me });

    res.json({ success: true });
  } catch (error) { next(error); }
};

module.exports = {
  getConversation, sendMessage, editMessage, reactToMessage,
  pinMessage, deleteMessage, getPinnedMessages, getChatPartners, markRead,
};