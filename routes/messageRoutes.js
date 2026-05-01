const express = require("express");
const router = express.Router();
const {
  getConversation, sendMessage, editMessage, reactToMessage,
  pinMessage, deleteMessage, getPinnedMessages, getChatPartners, markRead,
} = require("../controllers/messageController");
const { protect } = require("../middleware/authMiddleware");

router.use(protect);
router.get("/partners", getChatPartners);
router.get("/pinned/:partner", getPinnedMessages);
router.get("/:partner", getConversation);
router.post("/", sendMessage);
router.put("/:id/edit", editMessage);
router.put("/:id/react", reactToMessage);
router.put("/:id/pin", pinMessage);
router.delete("/:id", deleteMessage);
router.put("/read/:partner", markRead);

module.exports = router;