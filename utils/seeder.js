/**
 * EPMS Complete Database Seeder
 * Run: node utils/seeder.js
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const mongoose = require("mongoose");
const bcrypt   = require("bcryptjs");

/* ═══════════════════════════════════════════
   1. CONNECT
═══════════════════════════════════════════ */
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);
    console.log(`\n✅ MongoDB Connected: ${conn.connection.host}`);
    console.log(`📦 Database: ${conn.connection.name}\n`);
  } catch (error) {
    console.error(`❌ MongoDB Connection Failed: ${error.message}`);
    process.exit(1);
  }
};

/* ═══════════════════════════════════════════
   2. SCHEMAS — NO pre() hooks in seeder
      netSalary calculated manually below
═══════════════════════════════════════════ */

const userSchema = new mongoose.Schema(
  {
    username: {
      type:      String,
      required:  true,
      unique:    true,
      trim:      true,
      lowercase: true,
    },
    password: {
      type:     String,
      required: true,
    },
    role: {
      type:    String,
      enum:    ["admin", "hr"],
      default: "hr",
    },
    isActive: {
      type:    Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

const departmentSchema = new mongoose.Schema(
  {
    departmentCode: {
      type:      String,
      required:  true,
      unique:    true,
      trim:      true,
      uppercase: true,
    },
    departmentName: {
      type:     String,
      required: true,
      trim:     true,
    },
    grossSalary: {
      type:     Number,
      required: true,
      min:      0,
    },
    totalDeduction: {
      type:     Number,
      required: true,
      min:      0,
    },
    netSalary: {
      type: Number,
    },
  },
  { timestamps: true }
);

const employeeSchema = new mongoose.Schema(
  {
    employeeNumber: {
      type:      String,
      required:  true,
      unique:    true,
      trim:      true,
      uppercase: true,
    },
    firstName: {
      type:     String,
      required: true,
      trim:     true,
    },
    lastName: {
      type:     String,
      required: true,
      trim:     true,
    },
    position: {
      type:     String,
      required: true,
      trim:     true,
    },
    address: {
      type:     String,
      required: true,
      trim:     true,
    },
    telephone: {
      type:     String,
      required: true,
      trim:     true,
    },
    gender: {
      type:     String,
      required: true,
      enum:     ["Male", "Female"],
    },
    hiredDate: {
      type:     Date,
      required: true,
    },
    departmentCode: {
      type:      String,
      required:  true,
      trim:      true,
      uppercase: true,
    },
  },
  { timestamps: true }
);

const salarySchema = new mongoose.Schema(
  {
    employeeNumber: {
      type:      String,
      required:  true,
      trim:      true,
      uppercase: true,
    },
    departmentCode: {
      type:      String,
      required:  true,
      trim:      true,
      uppercase: true,
    },
    grossSalary: {
      type:     Number,
      required: true,
      min:      0,
    },
    totalDeduction: {
      type:     Number,
      required: true,
      min:      0,
    },
    netSalary: {
      type:     Number,
      required: true,
    },
    month: {
      type:     String,
      required: true,
      enum: [
        "January","February","March","April",
        "May","June","July","August",
        "September","October","November","December",
      ],
    },
    year: {
      type:    Number,
      default: () => new Date().getFullYear(),
    },
  },
  { timestamps: true }
);

/* ═══════════════════════════════════════════
   3. MODELS
   — use mongoose.models to avoid
     "Cannot overwrite model" error on re-run
═══════════════════════════════════════════ */
const User = mongoose.models.User ||
  mongoose.model("User", userSchema);

const Department = mongoose.models.Department ||
  mongoose.model("Department", departmentSchema);

const Employee = mongoose.models.Employee ||
  mongoose.model("Employee", employeeSchema);

const Salary = mongoose.models.Salary ||
  mongoose.model("Salary", salarySchema);

/* ═══════════════════════════════════════════
   4. SEED DATA
═══════════════════════════════════════════ */
const USERS = [
  { username: "admin", password: "admin123", role: "admin" },
  { username: "hr",    password: "hr1234",   role: "hr"    },
];

const DEPARTMENTS = [
  {
    departmentCode: "CW",
    departmentName: "Carwash",
    grossSalary:    300000,
    totalDeduction: 20000,
    netSalary:      280000,
  },
  {
    departmentCode: "ST",
    departmentName: "Stock",
    grossSalary:    200000,
    totalDeduction: 5000,
    netSalary:      195000,
  },
  {
    departmentCode: "MC",
    departmentName: "Mechanic",
    grossSalary:    450000,
    totalDeduction: 40000,
    netSalary:      410000,
  },
  {
    departmentCode: "ADMS",
    departmentName: "Administration Staff",
    grossSalary:    600000,
    totalDeduction: 70000,
    netSalary:      530000,
  },
];

const SAMPLE_EMPLOYEES = [
  {
    employeeNumber: "EMP001",
    firstName:      "Jean",
    lastName:       "Mutabazi",
    position:       "Car Wash Technician",
    address:        "Rubavu District",
    telephone:      "0781234567",
    gender:         "Male",
    hiredDate:      new Date("2022-03-15"),
    departmentCode: "CW",
  },
  {
    employeeNumber: "EMP002",
    firstName:      "Marie",
    lastName:       "Uwimana",
    position:       "Stock Manager",
    address:        "Kigali City",
    telephone:      "0782345678",
    gender:         "Female",
    hiredDate:      new Date("2021-07-01"),
    departmentCode: "ST",
  },
  {
    employeeNumber: "EMP003",
    firstName:      "Patrick",
    lastName:       "Niyonsaba",
    position:       "Senior Mechanic",
    address:        "Musanze District",
    telephone:      "0783456789",
    gender:         "Male",
    hiredDate:      new Date("2020-01-10"),
    departmentCode: "MC",
  },
  {
    employeeNumber: "EMP004",
    firstName:      "Alice",
    lastName:       "Kampire",
    position:       "HR Administrator",
    address:        "Kigali City",
    telephone:      "0784567890",
    gender:         "Female",
    hiredDate:      new Date("2019-05-20"),
    departmentCode: "ADMS",
  },
];

const SAMPLE_SALARIES = [
  {
    employeeNumber: "EMP001",
    departmentCode: "CW",
    grossSalary:    300000,
    totalDeduction: 20000,
    netSalary:      280000,
    month:          "May",
    year:           2025,
  },
  {
    employeeNumber: "EMP002",
    departmentCode: "ST",
    grossSalary:    200000,
    totalDeduction: 5000,
    netSalary:      195000,
    month:          "May",
    year:           2025,
  },
  {
    employeeNumber: "EMP003",
    departmentCode: "MC",
    grossSalary:    450000,
    totalDeduction: 40000,
    netSalary:      410000,
    month:          "May",
    year:           2025,
  },
  {
    employeeNumber: "EMP004",
    departmentCode: "ADMS",
    grossSalary:    600000,
    totalDeduction: 70000,
    netSalary:      530000,
    month:          "May",
    year:           2025,
  },
];

/* ═══════════════════════════════════════════
   5. HELPER
═══════════════════════════════════════════ */
const sep = (title) => {
  console.log(`\n${"─".repeat(52)}`);
  console.log(`  ${title}`);
  console.log(`${"─".repeat(52)}`);
};

/* ═══════════════════════════════════════════
   6. MAIN SEEDER
═══════════════════════════════════════════ */
const runSeeder = async () => {
  await connectDB();

  /* ── STEP 1: Drop & Recreate Indexes ── */
  sep("STEP 1: Setting Up Indexes");

  const indexJobs = [
    {
      col:     User.collection,
      index:   { username: 1 },
      options: { unique: true, name: "idx_users_username" },
      label:   "users.username (unique)",
    },
    {
      col:     Department.collection,
      index:   { departmentCode: 1 },
      options: { unique: true, name: "idx_departments_code" },
      label:   "departments.departmentCode (unique)",
    },
    {
      col:     Employee.collection,
      index:   { employeeNumber: 1 },
      options: { unique: true, name: "idx_employees_number" },
      label:   "employees.employeeNumber (unique)",
    },
    {
      col:     Employee.collection,
      index:   { departmentCode: 1 },
      options: { name: "idx_employees_department" },
      label:   "employees.departmentCode",
    },
    {
      col:     Employee.collection,
      index:   { firstName: 1, lastName: 1 },
      options: { name: "idx_employees_name" },
      label:   "employees.firstName + lastName",
    },
    {
      col:     Salary.collection,
      index:   { employeeNumber: 1, month: 1, year: 1 },
      options: { unique: true, name: "idx_salary_unique_per_month" },
      label:   "salaries.employeeNumber+month+year (unique)",
    },
    {
      col:     Salary.collection,
      index:   { month: 1, year: 1 },
      options: { name: "idx_salary_month_year" },
      label:   "salaries.month + year",
    },
    {
      col:     Salary.collection,
      index:   { departmentCode: 1 },
      options: { name: "idx_salary_department" },
      label:   "salaries.departmentCode",
    },
  ];

  for (const job of indexJobs) {
    try {
      await job.col.createIndex(job.index, job.options);
      console.log(`✅ Index: ${job.label}`);
    } catch (err) {
      /* If index exists with same spec but different name — drop and recreate */
      if (err.codeName === "IndexKeySpecsConflict" || err.code === 85 || err.code === 86) {
        try {
          await job.col.dropIndex(job.options.name).catch(() => {});
          await job.col.createIndex(job.index, job.options);
          console.log(`✅ Index recreated: ${job.label}`);
        } catch (e2) {
          console.warn(`⚠️  Index skipped (already correct): ${job.label}`);
        }
      } else {
        console.warn(`⚠️  Index skipped: ${job.label} — ${err.message}`);
      }
    }
  }

  /* ── STEP 2: Users ── */
  sep("STEP 2: Seeding Users");

  for (const userData of USERS) {
    try {
      const exists = await User.findOne({ username: userData.username });
      if (exists) {
        console.log(`ℹ️  User "${userData.username}" already exists — skipped`);
        continue;
      }
      const salt   = await bcrypt.genSalt(10);
      const hashed = await bcrypt.hash(userData.password, salt);
      await User.create({
        username: userData.username,
        password: hashed,
        role:     userData.role,
        isActive: true,
      });
      console.log(
        `✅ User → username: "${userData.username}" | ` +
        `password: "${userData.password}" | role: ${userData.role}`
      );
    } catch (err) {
      console.error(`❌ User "${userData.username}" failed: ${err.message}`);
    }
  }

  /* ── STEP 3: Departments ── */
  sep("STEP 3: Seeding Departments");

  for (const depData of DEPARTMENTS) {
    try {
      const exists = await Department.findOne({
        departmentCode: depData.departmentCode,
      });
      if (exists) {
        console.log(
          `ℹ️  Department "${depData.departmentCode}" already exists — skipped`
        );
        continue;
      }

      /* insertOne directly — bypasses any middleware issues */
      await Department.collection.insertOne({
        departmentCode: depData.departmentCode,
        departmentName: depData.departmentName,
        grossSalary:    depData.grossSalary,
        totalDeduction: depData.totalDeduction,
        netSalary:      depData.netSalary,
        createdAt:      new Date(),
        updatedAt:      new Date(),
      });

      console.log(
        `✅ Department → ${depData.departmentCode} | ` +
        `${depData.departmentName} | ` +
        `Gross: ${depData.grossSalary.toLocaleString()} | ` +
        `Deduction: ${depData.totalDeduction.toLocaleString()} | ` +
        `Net: ${depData.netSalary.toLocaleString()} RWF`
      );
    } catch (err) {
      console.error(
        `❌ Department "${depData.departmentCode}" failed: ${err.message}`
      );
    }
  }

  /* ── STEP 4: Employees ── */
  sep("STEP 4: Seeding Sample Employees");

  for (const empData of SAMPLE_EMPLOYEES) {
    try {
      const exists = await Employee.findOne({
        employeeNumber: empData.employeeNumber,
      });
      if (exists) {
        console.log(
          `ℹ️  Employee "${empData.employeeNumber}" already exists — skipped`
        );
        continue;
      }

      await Employee.collection.insertOne({
        ...empData,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      console.log(
        `✅ Employee → ${empData.employeeNumber} | ` +
        `${empData.firstName} ${empData.lastName} | ` +
        `${empData.position} | Dept: ${empData.departmentCode}`
      );
    } catch (err) {
      console.error(
        `❌ Employee "${empData.employeeNumber}" failed: ${err.message}`
      );
    }
  }

  /* ── STEP 5: Salaries ── */
  sep("STEP 5: Seeding Sample Salaries");

  for (const salData of SAMPLE_SALARIES) {
    try {
      const exists = await Salary.findOne({
        employeeNumber: salData.employeeNumber,
        month:          salData.month,
        year:           salData.year,
      });
      if (exists) {
        console.log(
          `ℹ️  Salary "${salData.employeeNumber}" ` +
          `${salData.month} ${salData.year} already exists — skipped`
        );
        continue;
      }

      await Salary.collection.insertOne({
        ...salData,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      console.log(
        `✅ Salary → ${salData.employeeNumber} | ` +
        `${salData.month} ${salData.year} | ` +
        `Net: ${salData.netSalary.toLocaleString()} RWF`
      );
    } catch (err) {
      console.error(
        `❌ Salary "${salData.employeeNumber}" ${salData.month} failed: ${err.message}`
      );
    }
  }

  /* ── STEP 6: Summary ── */
  sep("STEP 6: Database Verification");

  const userCount = await User.countDocuments();
  const depCount  = await Department.countDocuments();
  const empCount  = await Employee.countDocuments();
  const salCount  = await Salary.countDocuments();

  console.log(`
  📋 Collection Summary (EPMS1):
  ┌─────────────────────┬──────────┐
  │ Collection          │  Count   │
  ├─────────────────────┼──────────┤
  │ users               │  ${String(userCount).padEnd(7)} │
  │ departments         │  ${String(depCount).padEnd(7)} │
  │ employees           │  ${String(empCount).padEnd(7)} │
  │ salaries            │  ${String(salCount).padEnd(7)} │
  └─────────────────────┴──────────┘`);

  sep("LOGIN CREDENTIALS");

  console.log(`
  ┌──────────────┬──────────────┬──────────┐
  │ Username     │ Password     │ Role     │
  ├──────────────┼──────────────┼──────────┤
  │ admin        │ admin123     │ admin    │
  │ hr           │ hr1234       │ hr       │
  └──────────────┴──────────────┴──────────┘

  🎉 EPMS1 Database setup complete!
  `);

  await mongoose.connection.close();
  console.log("🔌 MongoDB connection closed.\n");
  process.exit(0);
};

/* ── Catch unhandled errors ── */
process.on("unhandledRejection", (err) => {
  console.error("❌ Unhandled:", err.message);
  mongoose.connection.close();
  sep("EMPLOYEE LOGIN INFO");
console.log(`
  Employees log in using:
  ┌─────────────────────────────────────────────┐
  │  Username  : their Employee Number (e.g. EMP001)  │
  │  Password  : their Telephone number         │
  └─────────────────────────────────────────────┘

  Example:
    Username : EMP001
    Password : 0781234567
`);
  process.exit(1);
});

runSeeder();