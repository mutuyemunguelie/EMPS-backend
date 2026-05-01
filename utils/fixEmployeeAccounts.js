// utils/fixEmployeeAccounts.js
require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt   = require("bcryptjs");

const run = async () => {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("✅ Connected:", process.env.MONGO_URI, "\n");

  const Employee = mongoose.model("Employee", new mongoose.Schema({
    employeeNumber: String,
    firstName: String,
    lastName: String,
    telephone: String,
    position: String,
    departmentCode: String,
  }, { strict: false }));

  const User = mongoose.model("User", new mongoose.Schema({
    username: String,
    password: String,
    role: String,
    employeeNumber: String,
    isActive: Boolean,
    blockedUsers: Array,
    permissions: Object,
    lastSeen: Date,
  }, { strict: false }));

  const employees = await Employee.find({}).lean();
  console.log(`📋 Found ${employees.length} employees in DB\n`);

  let created = 0;

  for (const emp of employees) {
    const username = emp.employeeNumber.toLowerCase();
    const exists   = await User.findOne({ username }).lean();

    if (exists) {
      console.log(`⏭  Already has account: ${username}`);
      continue;
    }

    const salt   = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(emp.telephone, salt);

    await User.collection.insertOne({
      username,
      password:       hashed,
      role:           "employee",
      employeeNumber: emp.employeeNumber,
      isActive:       true,
      blockedUsers:   [],
      permissions: {
        canViewOtherDepts:   false,
        canViewAllEmployees: false,
        canCrossDeptChat:    false,
      },
      lastSeen:  new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    console.log(`✅ Created: ${username} | Password: ${emp.telephone} | ${emp.firstName} ${emp.lastName}`);
    created++;
  }

  /* Print final list */
  console.log("\n═══════════════════════════════════════");
  console.log("       ALL USERS IN DATABASE");
  console.log("═══════════════════════════════════════");
  const allUsers = await User.find({}).select("username role isActive").lean();
  allUsers.forEach((u) => {
    console.log(`  ${u.role.padEnd(10)} | ${u.username.padEnd(15)} | ${u.isActive ? "✅ active" : "❌ inactive"}`);
  });

  console.log(`\n✅ Created ${created} new accounts\n`);
  await mongoose.connection.close();
  process.exit(0);
};

run().catch((e) => { console.error("❌", e.message); process.exit(1); });