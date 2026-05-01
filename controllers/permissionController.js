const PermissionRequest = require("../models/PermissionRequest");
const User = require("../models/User");
const Employee = require("../models/Employee");
const Notification = require("../models/Notification");
const logActivity = require("../utils/logActivity");

const getRequests = async (req, res, next) => {
  try {
    const { status } = req.query;
    const filter = {};
    if (status) filter.status = status;

    if (req.user.role !== "admin") {
      filter.requestedBy = req.user.username;
    }

    const list = await PermissionRequest.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, count: list.length, data: list });
  } catch (error) { next(error); }
};

const createRequest = async (req, res, next) => {
  try {
    const { type, targetUser, details } = req.body;
    if (!type) {
      return res.status(400).json({ success: false, message: "Type required." });
    }

    /* Check for existing pending request */
    const existing = await PermissionRequest.findOne({
      requestedBy: req.user.username,
      type,
      targetUser: targetUser || null,
      status: "pending",
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "You already have a pending request of this type.",
      });
    }

    const perm = await PermissionRequest.create({
      requestedBy: req.user.username,
      requestedByRole: req.user.role,
      type,
      targetUser: targetUser || null,
      details: details || null,
    });

    const admins = await User.find({ role: "admin" }).select("username");
    const notifs = admins.map((a) => ({
      recipient: a.username,
      type: "system",
      title: `🔑 Permission Request from ${req.user.username}`,
      body: `Type: ${type.replace(/_/g, " ")}${targetUser ? ` | Target: ${targetUser}` : ""}${details ? ` | Reason: ${details}` : ""}`,
      read: false,
      allowReplies: true,
      sender: req.user.username,
      senderRole: req.user.role,
      metadata: { permissionId: perm._id.toString(), type, targetUser },
      createdAt: new Date(),
      updatedAt: new Date(),
    }));

    if (notifs.length) await Notification.collection.insertMany(notifs);

    const io = req.app.get("io");
    if (io) {
      admins.forEach((a) => {
        io.to(`user_${a.username}`).emit("new_notification", {
          title: `🔑 Permission Request: ${type}`,
          body: `From ${req.user.username}`,
          allowReplies: true,
        });
        io.to(`user_${a.username}`).emit("permission_request_new", perm);
      });
    }

    res.status(201).json({ success: true, data: perm });
  } catch (error) { next(error); }
};

const reviewRequest = async (req, res, next) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ success: false, message: "Admin only." });
    }

    const { status, reviewNote } = req.body;
    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({ success: false, message: "Status must be approved or rejected." });
    }

    const perm = await PermissionRequest.findById(req.params.id);
    if (!perm) {
      return res.status(404).json({ success: false, message: "Request not found." });
    }

    if (perm.status !== "pending") {
      return res.status(400).json({
        success: false,
        message: `Request already ${perm.status}.`,
      });
    }

    perm.status = status;
    perm.reviewedBy = req.user.username;
    perm.reviewNote = reviewNote || null;
    await perm.save();

    const io = req.app.get("io");

    /* Apply approved permissions */
    if (status === "approved") {
      const targetQuery = perm.targetUser
        ? { username: perm.targetUser.toLowerCase() }
        : { username: perm.requestedBy.toLowerCase() };

      switch (perm.type) {
        case "view_other_depts":
          await User.updateOne(targetQuery, { "permissions.canViewOtherDepts": true });
          break;
        case "cross_dept_chat":
          await User.updateOne(targetQuery, { "permissions.canCrossDeptChat": true });
          break;
        case "view_all_employees":
          await User.updateOne(targetQuery, { "permissions.canViewAllEmployees": true });
          break;
        case "role_change":
          if (perm.details) {
            await User.updateOne(targetQuery, { role: perm.details });
          }
          break;
        case "delete_user":
          /* Permission granted — HR can now proceed with deletion */
          /* Send delete approved event so HR can proceed */
          if (io) {
            io.to(`user_${perm.requestedBy}`).emit("delete_permission_approved", {
              employeeNumber: perm.targetUser,
              permissionId: perm._id,
            });
          }
          break;
        default:
          break;
      }
    }

    /* Notify requester */
    const statusEmoji = status === "approved" ? "✅" : "❌";
    await Notification.collection.insertOne({
      recipient: perm.requestedBy,
      type: "system",
      title: `${statusEmoji} Permission ${status}: ${perm.type.replace(/_/g, " ")}`,
      body: reviewNote
        ? `Admin says: ${reviewNote}`
        : `Your request was ${status} by ${req.user.username}.`,
      read: false,
      allowReplies: true,
      sender: req.user.username,
      senderRole: "admin",
      metadata: {
        permissionId: perm._id.toString(),
        status,
        type: perm.type,
        targetUser: perm.targetUser,
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    if (io) {
      io.to(`user_${perm.requestedBy}`).emit("new_notification", {
        title: `${statusEmoji} Permission ${status}`,
        body: reviewNote || `Your request was ${status}`,
        allowReplies: true,
      });
      /* Real-time permission update on requester panel */
      io.to(`user_${perm.requestedBy}`).emit("permission_reviewed", perm);

      /* Update admin's own panel */
      io.to(`user_${req.user.username}`).emit("permission_reviewed", perm);
    }

    await logActivity({
      actor: req.user.username,
      actorRole: "admin",
      action: `${status === "approved" ? "Approved" : "Rejected"} permission request`,
      target: perm.requestedBy,
      details: `Type: ${perm.type} | ${reviewNote || "No note"}`,
      category: "permission",
    });

    res.json({ success: true, data: perm });
  } catch (error) { next(error); }
};

const deleteRequest = async (req, res, next) => {
  try {
    await PermissionRequest.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: "Deleted." });
  } catch (error) { next(error); }
};

module.exports = { getRequests, createRequest, reviewRequest, deleteRequest };