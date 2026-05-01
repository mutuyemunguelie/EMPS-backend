const ActivityLog = require("../models/ActivityLog");

const getLogs = async (req, res, next) => {
  try {
    const { category, actor, limit = 100 } = req.query;
    const filter = {};
    if (category) filter.category = category;
    if (actor) filter.actor = actor;

    const logs = await ActivityLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(Number(limit));

    res.json({ success: true, count: logs.length, data: logs });
  } catch (error) {
    next(error);
  }
};

module.exports = { getLogs };