const mongoose = require("mongoose");

const MONTHS = [
  "January", "February", "March", "April",
  "May", "June", "July", "August",
  "September", "October", "November", "December",
];

const salarySchema = new mongoose.Schema(
  {
    employeeNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    departmentCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    grossSalary: {
      type: Number,
      required: true,
      min: 0,
    },
    totalDeduction: {
      type: Number,
      required: true,
      min: 0,
    },
    netSalary: {
      type: Number,
      default: 0,
    },
    month: {
      type: String,
      required: true,
      enum: { values: MONTHS, message: "Invalid month" },
    },
    year: {
      type: Number,
      default: () => new Date().getFullYear(),
    },
  },
  { timestamps: true }
);

salarySchema.index(
  { employeeNumber: 1, month: 1, year: 1 },
  { unique: true }
);

module.exports = mongoose.models.Salary ||
  mongoose.model("Salary", salarySchema);