const express = require("express");
const router  = express.Router();
const { getSettings, updateSetting } = require("../controllers/settingsController");
const { protect, adminOnly } = require("../middleware/authMiddleware");

router.use(protect);

router.get("/",  getSettings);        /* GET  /api/settings       */
router.put("/",  adminOnly, updateSetting); /* PUT  /api/settings  body: {key, value} */

module.exports = router;