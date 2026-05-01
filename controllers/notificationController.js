const Notification = require("../models/Notification");
const NotificationReply = require("../models/NotificationReply");
const logActivity = require("../utils/logActivity");

const getNotifications = async (req, res, next) => {
  try {
    const notifs = await Notification.find({ recipient: req.user.username })
      .sort({ createdAt: -1 }).limit(80);
    const unread = await Notification.countDocuments({
      recipient: req.user.username, read: false,
    });
    res.json({ success: true, unread, data: notifs });
  } catch (error) { next(error); }
};

const markAllRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      { recipient: req.user.username, read: false },
      { read: true }
    );
    res.json({ success: true });
  } catch (error) { next(error); }
};

const markOneRead = async (req, res, next) => {
  try {
    await Notification.findByIdAndUpdate(req.params.id, { read: true });
    res.json({ success: true });
  } catch (error) { next(error); }
};

/* Delete single notification */
const deleteOne = async (req, res, next) => {
  try {
    await Notification.findOneAndDelete({
      _id: req.params.id,
      recipient: req.user.username,
    });
    res.json({ success: true, message: "Deleted." });
  } catch (error) { next(error); }
};

/* Delete all notifications */
const deleteAll = async (req, res, next) => {
  try {
    await Notification.deleteMany({ recipient: req.user.username });
    res.json({ success: true, message: "All notifications deleted." });
  } catch (error) { next(error); }
};

/* Delete selected notifications */
const deleteSelected = async (req, res, next) => {
  try {
    const { ids } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: "IDs array required." });
    }
    await Notification.deleteMany({
      _id: { $in: ids },
      recipient: req.user.username,
    });
    res.json({ success: true, message: `${ids.length} notification(s) deleted.` });
  } catch (error) { next(error); }
};

/* Get replies for a notification */
const getReplies = async (req, res, next) => {
  try {
    const replies = await NotificationReply.find({
      notificationId: req.params.id,
    }).sort({ createdAt: 1 });
    res.json({ success: true, data: replies });
  } catch (error) { next(error); }
};

/* Add reply to notification — notify all relevant parties */
const addReply = async (req, res, next) => {
  try {
    const { content } = req.body;
    if (!content?.trim()) {
      return res.status(400).json({ success: false, message: "Content required." });
    }

    const notif = await Notification.findById(req.params.id);
    if (!notif) {
      return res.status(404).json({ success: false, message: "Notification not found." });
    }

    const reply = await NotificationReply.create({
      notificationId: req.params.id,
      author: req.user.username,
      authorRole: req.user.role,
      content: content.trim(),
    });

    await Notification.findByIdAndUpdate(req.params.id, { $inc: { replyCount: 1 } });

    const io = req.app.get("io");

    /* Collect all parties to notify */
    const toNotify = new Set();

    /* Notify original notification sender */
    if (notif.sender && notif.sender !== req.user.username) {
      toNotify.add(notif.sender);
    }

    /* Notify notification recipient */
    if (notif.recipient !== req.user.username) {
      toNotify.add(notif.recipient);
    }

    /* Create DB notifications for each party */
    for (const username of toNotify) {
      await Notification.collection.insertOne({
        recipient: username,
        type: "system",
        title: `💬 ${req.user.username} replied to: ${notif.title.substring(0, 50)}`,
        body: content.trim().substring(0, 120),
        read: false,
        allowReplies: true,
        sender: req.user.username,
        senderRole: req.user.role,
        metadata: {
          notificationId: req.params.id,
          replyId: reply._id,
          originalTitle: notif.title,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      if (io) {
        io.to(`user_${username}`).emit("new_notification", {
          title: `💬 ${req.user.username} replied`,
          body: content.trim().substring(0, 100),
          allowReplies: true,
        });

        io.to(`user_${username}`).emit("notification_reply", {
          notificationId: req.params.id,
          reply,
        });
      }
    }

    /* Also emit to the replier so their UI updates */
    if (io) {
      io.to(`user_${req.user.username}`).emit("notification_reply", {
        notificationId: req.params.id,
        reply,
      });
    }

    res.status(201).json({ success: true, data: reply });
  } catch (error) { next(error); }
};

const reactToReply = async (req, res, next) => {
  try {
    const { emoji } = req.body;
    const reply = await NotificationReply.findById(req.params.replyId);
    if (!reply) {
      return res.status(404).json({ success: false, message: "Not found." });
    }

    const existing = reply.reactions.findIndex((r) => r.user === req.user.username);
    if (existing > -1) {
      if (reply.reactions[existing].emoji === (emoji || "👍")) {
        reply.reactions.splice(existing, 1);
      } else {
        reply.reactions[existing].emoji = emoji || "👍";
      }
    } else {
      reply.reactions.push({ user: req.user.username, emoji: emoji || "👍" });
    }

    await reply.save();

    const io = req.app.get("io");
    if (io) {
      const notif = await Notification.findById(req.params.id);
      if (notif) {
        io.to(`user_${notif.recipient}`).emit("reply_reaction", {
          notificationId: req.params.id,
          replyId: req.params.replyId,
          reactions: reply.reactions,
        });
        if (notif.sender) {
          io.to(`user_${notif.sender}`).emit("reply_reaction", {
            notificationId: req.params.id,
            replyId: req.params.replyId,
            reactions: reply.reactions,
          });
        }
      }
    }

    res.json({ success: true, data: reply });
  } catch (error) { next(error); }
};

module.exports = {
  getNotifications, markAllRead, markOneRead,
  deleteOne, deleteAll, deleteSelected,
  getReplies, addReply, reactToReply,
};