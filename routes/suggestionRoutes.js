const express = require("express");
const router = express.Router();
const { getSuggestions, createSuggestion, reviewSuggestion } = require("../controllers/suggestionController");
const { protect, hrOrAdmin } = require("../middleware/authMiddleware");

router.use(protect);
router.get("/", getSuggestions);
router.post("/", createSuggestion);
router.put("/:id/review", hrOrAdmin, reviewSuggestion);

module.exports = router;