const express = require("express");
const router = express.Router();
const {
  getAnnouncements, createAnnouncement, deleteAnnouncement,
} = require("../controllers/announcementController");
const { protect, hrOrAdmin } = require("../middleware/authMiddleware");

router.use(protect);
router.get("/", getAnnouncements);
router.post("/", hrOrAdmin, createAnnouncement);
router.delete("/:id", hrOrAdmin, deleteAnnouncement);

module.exports = router;