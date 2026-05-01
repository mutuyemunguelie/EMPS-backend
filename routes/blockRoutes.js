const express = require("express");
const router  = express.Router();
const {
  blockUser,
  unblockUser,
  getBlockedUsers,
} = require("../controllers/blockController");
const { protect } = require("../middleware/authMiddleware");

router.use(protect);

router.get("/",          getBlockedUsers);
router.post("/block",    blockUser);
router.post("/unblock",  unblockUser);

module.exports = router;