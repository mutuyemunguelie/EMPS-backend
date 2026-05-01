const Suggestion = require("../models/Suggestion");
const Notification = require("../models/Notification");
const User = require("../models/User");

const getSuggestions = async (req, res, next) => {
  try {
    const { status } = req.query;
    const filter = {};

    if (status) filter.status = status;

    if (req.user.role === "employee") {
      filter.author = req.user.username;
    }

    const list = await Suggestion.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, count: list.length, data: list });
  } catch (error) {
    next(error);
  }
};

const createSuggestion = async (req, res, next) => {
  try {
    const { title, content, target } = req.body;

    if (!title || !content) {
      return res.status(400).json({
        success: false,
        message: "Title and content required.",
      });
    }

    const sug = await Suggestion.create({
      author: req.user.username,
      authorRole: req.user.role,
      title,
      content,
      target: target || "admin",
    });

    const admins = await User.find({ role: "admin" }).select("username");

    const notifs = admins.map((a) => ({
      recipient: a.username,
      type: "system",
      title: `💡 New suggestion from ${req.user.username}`,
      body: title,
      read: false,
      metadata: { suggestionId: sug._id },
      createdAt: new Date(),
      updatedAt: new Date(),
    }));

    if (notifs.length) {
      await Notification.collection.insertMany(notifs);
    }

    const io = req.app.get("io");
    if (io) {
      admins.forEach((a) => {
        io.to(`user_${a.username}`).emit("new_notification", {
          type: "system",
          title: `💡 Suggestion from ${req.user.username}`,
          body: title,
        });
      });
    }

    res.status(201).json({ success: true, data: sug });
  } catch (error) {
    next(error);
  }
};

const reviewSuggestion = async (req, res, next) => {
  try {
    const { status, reviewNote } = req.body;

    const sug = await Suggestion.findById(req.params.id);
    if (!sug) {
      return res.status(404).json({ success: false, message: "Not found." });
    }

    sug.status = status;
    sug.reviewedBy = req.user.username;
    sug.reviewNote = reviewNote || null;
    await sug.save();

    await Notification.collection.insertOne({
      recipient: sug.author,
      type: "system",
      title: `Suggestion ${status}: ${sug.title}`,
      body: reviewNote || `Your suggestion was ${status}.`,
      read: false,
      metadata: { suggestionId: sug._id },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const io = req.app.get("io");
    if (io) {
      io.to(`user_${sug.author}`).emit("new_notification", {
        type: "system",
        title: `Suggestion ${status}`,
        body: sug.title,
      });
    }

    res.json({ success: true, data: sug });
  } catch (error) {
    next(error);
  }
};

module.exports = { getSuggestions, createSuggestion, reviewSuggestion };