const express = require("express");
const router = express.Router();
const { getLogs } = require("../controllers/activityController");
const { protect, adminOnly } = require("../middleware/authMiddleware");

router.use(protect, adminOnly);
router.get("/", getLogs);

module.exports = router;