const express = require("express");
const router = express.Router();
const {
  getRequests, createRequest, reviewRequest, deleteRequest,
} = require("../controllers/permissionController");
const { protect } = require("../middleware/authMiddleware");

router.use(protect);
router.get("/", getRequests);
router.post("/", createRequest);
router.put("/:id/review", reviewRequest);
router.delete("/:id", deleteRequest);

module.exports = router;