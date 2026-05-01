const express = require("express");
const router  = express.Router();
const {
  getAllSalaries,
  getSalaryById,
  getPayrollReport,
  createSalary,
  updateSalary,
  deleteSalary,
} = require("../controllers/salaryController");
const { protect } = require("../middleware/authMiddleware");

router.use(protect);

/* Report route BEFORE /:id to avoid conflict */
router.get("/report", getPayrollReport);

router.route("/")
  .get(getAllSalaries)
  .post(createSalary);

router.route("/:id")
  .get(getSalaryById)
  .put(updateSalary)
  .delete(deleteSalary);

module.exports = router;