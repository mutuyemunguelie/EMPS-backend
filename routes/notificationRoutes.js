const express = require("express");
const router = express.Router();
const {
  getNotifications, markAllRead, markOneRead,
  deleteOne, deleteAll, deleteSelected,
  getReplies, addReply, reactToReply,
} = require("../controllers/notificationController");
const { protect } = require("../middleware/authMiddleware");

router.use(protect);

router.get("/", getNotifications);
router.put("/read-all", markAllRead);
router.delete("/delete-all", deleteAll);
router.delete("/delete-selected", deleteSelected);
router.put("/:id/read", markOneRead);
router.delete("/:id", deleteOne);
router.get("/:id/replies", getReplies);
router.post("/:id/replies", addReply);
router.put("/:id/replies/:replyId/react", reactToReply);

module.exports = router;