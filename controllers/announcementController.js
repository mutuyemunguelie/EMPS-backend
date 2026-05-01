const Announcement = require("../models/Announcement");
const Notification = require("../models/Notification");
const User = require("../models/User");

const getAnnouncements = async (req, res, next) => {
  try {
    const { target } = req.query;
    const filter = {};
    if (target) {
      filter.$or = [{ target: "all" }, { target }];
    }
    const list = await Announcement.find(filter).sort({ createdAt: -1 }).limit(50);
    res.json({ success: true, count: list.length, data: list });
  } catch (error) { next(error); }
};

const createAnnouncement = async (req, res, next) => {
  try {
    const { title, content, target, priority } = req.body;
    if (!title || !content) {
      return res.status(400).json({ success: false, message: "Title and content required." });
    }

    const announcement = await Announcement.create({
      title,
      content,
      postedBy: req.user.username,
      postedByRole: req.user.role,
      target: target || "all",
      priority: priority || "normal",
    });

    /* Notify all users */
    const users = await User.find({}).select("username");
    const notifDocs = users.map((u) => ({
      recipient: u.username,
      type: "system",
      title: `📢 ${title}`,
      body: content.substring(0, 100),
      read: false,
      metadata: { announcementId: announcement._id },
      createdAt: new Date(),
      updatedAt: new Date(),
    }));

    if (notifDocs.length > 0) {
      await Notification.collection.insertMany(notifDocs);
    }

    const io = req.app.get("io");
    if (io) {
      io.emit("new_announcement", announcement);
      io.emit("new_notification", {
        type: "system",
        title: `📢 ${title}`,
        body: content.substring(0, 100),
      });
    }

    res.status(201).json({ success: true, data: announcement });
  } catch (error) { next(error); }
};

const deleteAnnouncement = async (req, res, next) => {
  try {
    const ann = await Announcement.findById(req.params.id);
    if (!ann) return res.status(404).json({ success: false, message: "Not found." });
    if (ann.postedBy !== req.user.username && req.user.role !== "admin") {
      return res.status(403).json({ success: false, message: "Not allowed." });
    }
    await ann.deleteOne();
    res.json({ success: true, message: "Deleted." });
  } catch (error) { next(error); }
};

module.exports = { getAnnouncements, createAnnouncement, deleteAnnouncement };