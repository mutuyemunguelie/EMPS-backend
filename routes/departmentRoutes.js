const express = require("express");
const router = express.Router();
const {
  getAllDepartments, getDepartmentById,
  createDepartment, updateDepartment, deleteDepartment,
} = require("../controllers/departmentController");
const { protect, hrOrAdmin } = require("../middleware/authMiddleware");

router.use(protect);

router.get("/", getAllDepartments);
router.get("/:id", getDepartmentById);
router.post("/", hrOrAdmin, createDepartment);
router.put("/:id", hrOrAdmin, updateDepartment);
router.delete("/:id", hrOrAdmin, deleteDepartment);

module.exports = router;