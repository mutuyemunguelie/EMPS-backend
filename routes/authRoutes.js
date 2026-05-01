const express = require("express");
const router = express.Router();
const {
  login, logout, getMe, register, changePassword,
  getAllUsers, getAllMessageableUsers,
  toggleUserStatus, deleteUser, updatePermissions,
} = require("../controllers/authController");
const { protect, adminOnly } = require("../middleware/authMiddleware");

router.post("/login",    login);
router.post("/logout",   logout);
router.post("/register", register);

router.get("/me",          protect, getMe);
router.put("/change-password", protect, changePassword);

/* All authenticated users see this list */
router.get("/users",       protect, getAllUsers);
router.get("/messageable", protect, getAllMessageableUsers);

/* Admin only */
router.put("/users/:id/toggle",      protect, adminOnly, toggleUserStatus);
router.delete("/users/:id",          protect, adminOnly, deleteUser);
router.put("/users/:id/permissions", protect, adminOnly, updatePermissions);

module.exports = router;