const express = require("express");
const router = express.Router();
const {
  getAllGroups, getGroupMessages,
  sendGroupMessage, joinGroup, reactGroupMessage,
} = require("../controllers/groupChatController");
const { protect } = require("../middleware/authMiddleware");

router.use(protect);
router.get("/", getAllGroups);
router.get("/:id/messages", getGroupMessages);
router.post("/:id/messages", sendGroupMessage);
router.post("/:id/join", joinGroup);
router.put("/:id/messages/:messageId/react", reactGroupMessage);

module.exports = router;