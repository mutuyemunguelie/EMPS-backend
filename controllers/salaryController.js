const Salary = require("../models/Salary");
const Employee = require("../models/Employee");
const Department = require("../models/Department");
const User = require("../models/User");
const Notification = require("../models/Notification");
const logActivity = require("../utils/logActivity");

const notifyAdmins = async (io, title, body, metadata, actor) => {
  const admins = await User.find({ role: "admin" }).select("username");
  const notifs = admins.map((a) => ({
    recipient: a.username,
    type: "system",
    title, body,
    read: false,
    allowReplies: true,
    sender: actor,
    senderRole: "hr",
    metadata,
    createdAt: new Date(),
    updatedAt: new Date(),
  }));
  if (notifs.length) await Notification.collection.insertMany(notifs);
  if (io) {
    admins.forEach((a) => {
      io.to(`user_${a.username}`).emit("new_notification", { title, body, allowReplies: true });
    });
  }
};

const notifyHRs = async (io, title, body, metadata, actor) => {
  const hrs = await User.find({ role: "hr" }).select("username");
  const notifs = hrs.map((h) => ({
    recipient: h.username,
    type: "salary_posted",
    title, body,
    read: false,
    allowReplies: true,
    sender: actor,
    senderRole: "admin",
    metadata,
    createdAt: new Date(),
    updatedAt: new Date(),
  }));
  if (notifs.length) await Notification.collection.insertMany(notifs);
  if (io) {
    hrs.forEach((h) => {
      io.to(`user_${h.username}`).emit("new_notification", { title, body, allowReplies: true });
    });
  }
};

const getAllSalaries = async (req, res, next) => {
  try {
    const { month, year, employeeNumber } = req.query;
    const filter = {};
    if (month) filter.month = month;
    if (year) filter.year = Number(year);
    if (employeeNumber) filter.employeeNumber = employeeNumber.toUpperCase();
    const salaries = await Salary.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, count: salaries.length, data: salaries });
  } catch (error) { next(error); }
};

const getPayrollReport = async (req, res, next) => {
  try {
    const { month, year } = req.query;
    if (!month) return res.status(400).json({ success: false, message: "Month required." });
    const filter = { month };
    if (year) filter.year = Number(year);

    const report = await Salary.aggregate([
      { $match: filter },
      {
        $lookup: {
          from: "employees",
          localField: "employeeNumber",
          foreignField: "employeeNumber",
          as: "employee",
        },
      },
      { $unwind: { path: "$employee", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "departments",
          localField: "departmentCode",
          foreignField: "departmentCode",
          as: "department",
        },
      },
      { $unwind: { path: "$department", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 1, employeeNumber: 1, month: 1, year: 1,
          grossSalary: 1, totalDeduction: 1, netSalary: 1,
          firstName: "$employee.firstName",
          lastName: "$employee.lastName",
          position: "$employee.position",
          departmentCode: "$department.departmentCode",
          departmentName: "$department.departmentName",
        },
      },
      { $sort: { lastName: 1, firstName: 1 } },
    ]);

    res.json({ success: true, month, count: report.length, data: report });
  } catch (error) { next(error); }
};

const getSalaryById = async (req, res, next) => {
  try {
    const sal = await Salary.findById(req.params.id);
    if (!sal) return res.status(404).json({ success: false, message: "Not found." });
    res.json({ success: true, data: sal });
  } catch (error) { next(error); }
};

const notifyEmployee = async (io, empNumber, title, body, actor, actorRole, metadata) => {
  const empUsername = empNumber.toLowerCase();
  await Notification.collection.insertOne({
    recipient: empUsername,
    type: "salary_posted",
    title,
    body,
    read: false,
    allowReplies: true,
    sender: actor,
    senderRole: actorRole,
    metadata,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  if (io) {
    io.to(`user_${empUsername}`).emit("new_notification", {
      title, body, allowReplies: true,
    });
  }
};

const createSalary = async (req, res, next) => {
  try {
    const {
      employeeNumber, departmentCode, grossSalary, totalDeduction, month, year,
    } = req.body;

    if (!employeeNumber || !departmentCode || grossSalary === undefined ||
        totalDeduction === undefined || !month) {
      return res.status(400).json({ success: false, message: "All fields required." });
    }

    if (Number(totalDeduction) >= Number(grossSalary)) {
      return res.status(400).json({ success: false, message: "Deduction must be less than gross." });
    }

    const employee = await Employee.findOne({ employeeNumber: employeeNumber.toUpperCase().trim() });
    if (!employee) {
      return res.status(404).json({ success: false, message: `Employee "${employeeNumber}" not found.` });
    }

    const dept = await Department.findOne({ departmentCode: departmentCode.toUpperCase().trim() });
    if (!dept) {
      return res.status(404).json({ success: false, message: `Department "${departmentCode}" not found.` });
    }

    const currentYear = year || new Date().getFullYear();
    const dup = await Salary.findOne({
      employeeNumber: employeeNumber.toUpperCase().trim(),
      month,
      year: currentYear,
    });
    if (dup) {
      return res.status(409).json({
        success: false,
        message: `Salary already exists for ${month} ${currentYear}.`,
      });
    }

    const gross = Number(grossSalary);
    const ded = Number(totalDeduction);
    const net = gross - ded;

    const result = await Salary.collection.insertOne({
      employeeNumber: employeeNumber.toUpperCase().trim(),
      departmentCode: departmentCode.toUpperCase().trim(),
      grossSalary: gross,
      totalDeduction: ded,
      netSalary: net,
      month,
      year: currentYear,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const io = req.app.get("io");

    /* Notify employee */
    await notifyEmployee(
      io,
      employeeNumber.toUpperCase().trim(),
      `💰 Salary recorded for ${month} ${currentYear}`,
      `Your net salary for ${month} ${currentYear} is ${net.toLocaleString()} RWF (Gross: ${gross.toLocaleString()} - Deduction: ${ded.toLocaleString()}). Posted by ${req.user.username}.`,
      req.user.username,
      req.user.role,
      { salaryId: result.insertedId, month, year: currentYear, action: "create_salary" }
    );

    await logActivity({
      actor: req.user.username,
      actorRole: req.user.role,
      action: "Created salary record",
      target: employeeNumber.toUpperCase(),
      details: `${month} ${currentYear} | Net: ${net.toLocaleString()} RWF`,
      category: "salary",
    });

    /* Notify admins if HR */
    if (req.user.role === "hr") {
      await notifyAdmins(
        io,
        `💰 HR added salary: ${employee.firstName} ${employee.lastName}`,
        `${req.user.username} recorded ${month} ${currentYear} salary for ${employeeNumber}. Net: ${net.toLocaleString()} RWF`,
        { salaryId: result.insertedId, action: "create_salary" },
        req.user.username
      );
    }

    /* If admin notify HR */
    if (req.user.role === "admin") {
      await notifyHRs(
        io,
        `💰 Admin added salary: ${employee.firstName} ${employee.lastName}`,
        `Admin ${req.user.username} recorded ${month} ${currentYear} salary for ${employeeNumber}`,
        { salaryId: result.insertedId, action: "create_salary" },
        req.user.username
      );
    }

    const created = await Salary.findById(result.insertedId);
    res.status(201).json({ success: true, data: created });
  } catch (error) { next(error); }
};

const updateSalary = async (req, res, next) => {
  try {
    const sal = await Salary.findById(req.params.id);
    if (!sal) return res.status(404).json({ success: false, message: "Not found." });

    const { grossSalary, totalDeduction, month, departmentCode } = req.body;
    const newGross = grossSalary !== undefined ? Number(grossSalary) : sal.grossSalary;
    const newDed = totalDeduction !== undefined ? Number(totalDeduction) : sal.totalDeduction;

    if (newDed >= newGross) {
      return res.status(400).json({ success: false, message: "Deduction must be less than gross." });
    }

    const updated = await Salary.findByIdAndUpdate(
      req.params.id,
      {
        grossSalary: newGross,
        totalDeduction: newDed,
        netSalary: newGross - newDed,
        ...(month && { month }),
        ...(departmentCode && { departmentCode: departmentCode.toUpperCase().trim() }),
        updatedAt: new Date(),
      },
      { new: true, runValidators: true }
    );

    const io = req.app.get("io");

    /* Notify employee of change */
    await notifyEmployee(
      io,
      sal.employeeNumber,
      `✏️ Your salary was modified`,
      `Your ${sal.month} ${sal.year} salary was updated by ${req.user.username}. New net: ${(newGross - newDed).toLocaleString()} RWF`,
      req.user.username,
      req.user.role,
      { salaryId: sal._id, action: "update_salary" }
    );

    await logActivity({
      actor: req.user.username,
      actorRole: req.user.role,
      action: "Updated salary record",
      target: sal.employeeNumber,
      details: `${sal.month} ${sal.year} | New net: ${(newGross - newDed).toLocaleString()} RWF`,
      category: "salary",
    });

    if (req.user.role === "hr") {
      await notifyAdmins(
        io,
        `✏️ HR updated salary: ${sal.employeeNumber}`,
        `${req.user.username} updated ${sal.month} ${sal.year} salary. New net: ${(newGross - newDed).toLocaleString()} RWF`,
        { salaryId: sal._id, action: "update_salary" },
        req.user.username
      );
    }

    if (req.user.role === "admin") {
      await notifyHRs(
        io,
        `✏️ Admin updated salary: ${sal.employeeNumber}`,
        `Admin ${req.user.username} updated salary for ${sal.employeeNumber}`,
        { salaryId: sal._id, action: "update_salary" },
        req.user.username
      );
    }

    res.json({ success: true, data: updated });
  } catch (error) { next(error); }
};

const deleteSalary = async (req, res, next) => {
  try {
    const sal = await Salary.findById(req.params.id);
    if (!sal) return res.status(404).json({ success: false, message: "Not found." });

    await sal.deleteOne();
    const io = req.app.get("io");

    /* Notify employee */
    await notifyEmployee(
      io,
      sal.employeeNumber,
      `🗑️ Salary record removed`,
      `Your ${sal.month} ${sal.year} salary record was deleted by ${req.user.username}.`,
      req.user.username,
      req.user.role,
      { action: "delete_salary" }
    );

    await logActivity({
      actor: req.user.username,
      actorRole: req.user.role,
      action: "Deleted salary record",
      target: sal.employeeNumber,
      details: `${sal.month} ${sal.year}`,
      category: "salary",
    });

    if (req.user.role === "hr") {
      await notifyAdmins(
        io,
        `🗑️ HR deleted salary: ${sal.employeeNumber}`,
        `${req.user.username} deleted ${sal.month} ${sal.year} salary`,
        { action: "delete_salary" },
        req.user.username
      );
    }

    if (req.user.role === "admin") {
      await notifyHRs(
        io,
        `🗑️ Admin deleted salary: ${sal.employeeNumber}`,
        `Admin ${req.user.username} deleted ${sal.month} ${sal.year} salary for ${sal.employeeNumber}`,
        { action: "delete_salary" },
        req.user.username
      );
    }

    res.json({ success: true, message: "Deleted.", data: {} });
  } catch (error) { next(error); }
};

module.exports = {
  getAllSalaries, getSalaryById, getPayrollReport,
  createSalary, updateSalary, deleteSalary,
};