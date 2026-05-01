const User = require("../models/User");
const logActivity = require("../utils/logActivity");

const getBlockedUsers = async (req, res, next) => {
  try {
    const user = await User.findOne({ username: req.user.username });
    res.json({ success: true, data: user?.blockedUsers || [] });
  } catch (error) { next(error); }
};

const blockUser = async (req, res, next) => {
  try {
    const me     = req.user.username;
    const { target } = req.body;

    if (!target) {
      return res.status(400).json({ success: false, message: "Target required." });
    }
    if (target.toLowerCase() === me) {
      return res.status(400).json({ success: false, message: "Cannot block yourself." });
    }

    await User.updateOne(
      { username: me },
      { $addToSet: { blockedUsers: target.toLowerCase() } }
    );

    await logActivity({
      actor: me, actorRole: req.user.role,
      action: "Blocked user", target: target.toLowerCase(), category: "user",
    });

    res.json({ success: true, message: `${target} blocked.` });
  } catch (error) { next(error); }
};

const unblockUser = async (req, res, next) => {
  try {
    const me     = req.user.username;
    const { target } = req.body;

    if (!target) {
      return res.status(400).json({ success: false, message: "Target required." });
    }

    await User.updateOne(
      { username: me },
      { $pull: { blockedUsers: target.toLowerCase() } }
    );

    res.json({ success: true, message: `${target} unblocked.` });
  } catch (error) { next(error); }
};

module.exports = { getBlockedUsers, blockUser, unblockUser };