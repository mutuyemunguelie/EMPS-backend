const express = require("express");
const router = express.Router();
const {
  getAllEmployees, getEmployeeById, createEmployee, updateEmployee, deleteEmployee,
} = require("../controllers/employeeController");
const { protect, hrOrAdmin } = require("../middleware/authMiddleware");

router.use(protect);

router.get("/", getAllEmployees);
router.get("/:id", getEmployeeById);
router.post("/", hrOrAdmin, createEmployee);
router.put("/:id", hrOrAdmin, updateEmployee);
router.delete("/:id", hrOrAdmin, deleteEmployee);

module.exports = router;