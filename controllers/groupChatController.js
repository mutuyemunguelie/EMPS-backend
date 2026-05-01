const GroupChat = require("../models/GroupChat");
const User = require("../models/User");
const Employee = require("../models/Employee");
const logActivity = require("../utils/logActivity");

/* Get or create the global employees group */
const ensureGlobalGroup = async () => {
  let group = await GroupChat.findOne({ type: "all_employees", isActive: true });
  if (!group) {
    const allUsers = await User.find({ isActive: true }).select("username");
    group = await GroupChat.create({
      name: "SmartPark — All Staff",
      description: "Company-wide group for all staff members",
      type: "all_employees",
      members: allUsers.map((u) => u.username),
      admins: [],
      createdBy: "system",
    });
  }
  return group;
};

const getAllGroups = async (req, res, next) => {
  try {
    const me = req.user.username;
    const groups = await GroupChat.find({
      members: me,
      isActive: true,
    }).select("-messages").sort({ updatedAt: -1 });
    res.json({ success: true, data: groups });
  } catch (error) { next(error); }
};

const getGroupMessages = async (req, res, next) => {
  try {
    const group = await GroupChat.findById(req.params.id);
    if (!group) return res.status(404).json({ success: false, message: "Group not found." });
    if (!group.members.includes(req.user.username)) {
      return res.status(403).json({ success: false, message: "Not a member." });
    }
    const messages = group.messages.slice(-200);
    res.json({ success: true, data: messages });
  } catch (error) { next(error); }
};

const sendGroupMessage = async (req, res, next) => {
  try {
    const { content, replyTo } = req.body;
    if (!content?.trim()) {
      return res.status(400).json({ success: false, message: "Content required." });
    }

    const group = await GroupChat.findById(req.params.id);
    if (!group) return res.status(404).json({ success: false, message: "Group not found." });
    if (!group.members.includes(req.user.username)) {
      return res.status(403).json({ success: false, message: "Not a member." });
    }

    const msg = {
      sender: req.user.username,
      senderRole: req.user.role,
      content: content.trim(),
      isDeleted: false,
      reactions: [],
      replyTo: replyTo || null,
      createdAt: new Date(),
    };

    group.messages.push(msg);
    group.updatedAt = new Date();
    await group.save();

    const newMsg = group.messages[group.messages.length - 1];

    const io = req.app.get("io");
    if (io) {
      io.to(`group_${group._id}`).emit("group_message", {
        groupId: group._id,
        message: newMsg,
      });
    }

    res.status(201).json({ success: true, data: newMsg });
  } catch (error) { next(error); }
};

const joinGroup = async (req, res, next) => {
  try {
    const group = await GroupChat.findById(req.params.id);
    if (!group) return res.status(404).json({ success: false, message: "Not found." });

    if (!group.members.includes(req.user.username)) {
      group.members.push(req.user.username);
      await group.save();

      const io = req.app.get("io");
      if (io) {
        io.to(`group_${group._id}`).emit("member_joined", {
          groupId: group._id,
          username: req.user.username,
        });
      }
    }
    res.json({ success: true, message: "Joined group." });
  } catch (error) { next(error); }
};

const reactGroupMessage = async (req, res, next) => {
  try {
    const { messageId } = req.params;
    const { emoji } = req.body;
    const group = await GroupChat.findById(req.params.id);
    if (!group) return res.status(404).json({ success: false, message: "Not found." });

    const msg = group.messages.id(messageId);
    if (!msg) return res.status(404).json({ success: false, message: "Message not found." });

    const existing = msg.reactions.findIndex((r) => r.user === req.user.username);
    if (existing > -1) {
      if (msg.reactions[existing].emoji === (emoji || "👍")) {
        msg.reactions.splice(existing, 1);
      } else {
        msg.reactions[existing].emoji = emoji || "👍";
      }
    } else {
      msg.reactions.push({ user: req.user.username, emoji: emoji || "👍" });
    }

    await group.save();

    const io = req.app.get("io");
    if (io) {
      io.to(`group_${group._id}`).emit("group_message_reaction", {
        groupId: group._id,
        messageId,
        reactions: msg.reactions,
      });
    }

    res.json({ success: true, data: msg.reactions });
  } catch (error) { next(error); }
};

/* Add new user to all groups they should belong to */
const addUserToGroups = async (username, role) => {
  try {
    const group = await ensureGlobalGroup();
    if (!group.members.includes(username.toLowerCase())) {
      group.members.push(username.toLowerCase());
      await group.save();
    }
  } catch (err) {
    console.error("addUserToGroups error:", err.message);
  }
};

module.exports = {
  getAllGroups, getGroupMessages, sendGroupMessage,
  joinGroup, reactGroupMessage, addUserToGroups, ensureGlobalGroup,
};