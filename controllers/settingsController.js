const SystemSettings = require("../models/SystemSettings");
const User           = require("../models/User");
const Notification   = require("../models/Notification");
const logActivity    = require("../utils/logActivity");

/* GET /api/settings — returns all settings as a flat map */
const getSettings = async (req, res, next) => {
  try {
    const all = await SystemSettings.find().lean();
    const map = {};
    all.forEach((s) => { map[s.key] = s.value; });
    res.json({ success: true, data: map });
  } catch (error) { next(error); }
};

/* PUT /api/settings — body: { key, value } */
const updateSetting = async (req, res, next) => {
  try {
    const { key, value } = req.body;

    if (!key) {
      return res.status(400).json({
        success: false,
        message: "Setting key is required in request body.",
      });
    }

    if (value === undefined || value === null) {
      return res.status(400).json({
        success: false,
        message: "Setting value is required.",
      });
    }

    /* Save to DB */
    await SystemSettings.findOneAndUpdate(
      { key },
      { key, value, updatedBy: req.user.username },
      { upsert: true, new: true }
    );

    /* Human-readable notification messages */
    const messages = {
      cross_dept_chat_enabled: value
        ? "✅ Cross-department chat has been ENABLED. Employees can now message colleagues in other departments."
        : "🚫 Cross-department chat has been DISABLED. Employees can only chat within their own department.",
      employee_view_others_enabled: value
        ? "✅ Employee profile viewing is now ENABLED."
        : "🚫 Employee profile viewing has been RESTRICTED.",
      employee_suggestions_enabled: value
        ? "✅ Employee suggestions are now ENABLED."
        : "🚫 Employee suggestions have been DISABLED.",
      public_announcements: value
        ? "✅ Public announcements are now ENABLED."
        : "🚫 Public announcements have been DISABLED.",
    };

    const notifBody = messages[key] || `Setting "${key}" changed to ${value}.`;

    /* Notify all users */
    const allUsers = await User.find({ isActive: true }).select("username");
    if (allUsers.length > 0) {
      const notifDocs = allUsers.map((u) => ({
        recipient:   u.username,
        type:        "setting_change",
        title:       "⚙️ System Setting Changed by Admin",
        body:        notifBody,
        read:        false,
        allowReplies: false,
        sender:      req.user.username,
        senderRole:  "admin",
        metadata:    { key, value, changedBy: req.user.username },
        createdAt:   new Date(),
        updatedAt:   new Date(),
      }));
      await Notification.collection.insertMany(notifDocs);
    }

    /* Socket broadcast */
    const io = req.app.get("io");
    if (io) {
      /* Broadcast updated setting to all clients */
      io.emit("settings_updated", { key, value });

      /* Broadcast notification */
      io.emit("new_notification", {
        type:  "setting_change",
        title: "⚙️ System Setting Changed",
        body:  notifBody,
      });

      /* For cross dept chat — enforce immediately */
      if (key === "cross_dept_chat_enabled" && !value) {
        io.emit("enforce_setting", {
          key,
          value,
          message: "Cross-department chat has been disabled by admin.",
        });
      }
    }

    /* Log activity */
    await logActivity({
      actor:     req.user.username,
      actorRole: req.user.role,
      action:    `Changed setting: ${key}`,
      details:   `Value: ${value}`,
      category:  "setting",
      metadata:  { key, value },
    });

    res.json({
      success: true,
      message: "Setting updated successfully.",
      data:    { key, value },
    });
  } catch (error) { next(error); }
};

module.exports = { getSettings, updateSetting };