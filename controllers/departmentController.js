const Department = require("../models/Department");
const Employee = require("../models/Employee");
const User = require("../models/User");
const Notification = require("../models/Notification");
const logActivity = require("../utils/logActivity");

const getAllDepartments = async (req, res, next) => {
  try {
    const departments = await Department.find().sort({ createdAt: -1 });
    res.json({ success: true, count: departments.length, data: departments });
  } catch (error) { next(error); }
};

const getDepartmentById = async (req, res, next) => {
  try {
    const dept = await Department.findById(req.params.id);
    if (!dept) return res.status(404).json({ success: false, message: "Not found." });
    const empCount = await Employee.countDocuments({ departmentCode: dept.departmentCode });
    res.json({ success: true, data: { ...dept.toObject(), employeeCount: empCount } });
  } catch (error) { next(error); }
};

const createDepartment = async (req, res, next) => {
  try {
    const { departmentCode, departmentName, grossSalary, totalDeduction } = req.body;

    if (!departmentCode || !departmentName || grossSalary === undefined || totalDeduction === undefined) {
      return res.status(400).json({ success: false, message: "All fields required." });
    }

    if (Number(totalDeduction) >= Number(grossSalary)) {
      return res.status(400).json({ success: false, message: "Deduction must be less than gross." });
    }

    const exists = await Department.findOne({
      departmentCode: departmentCode.toUpperCase().trim(),
    });
    if (exists) {
      return res.status(409).json({
        success: false,
        message: `Department code "${departmentCode.toUpperCase()}" already exists.`,
      });
    }

    const gross = Number(grossSalary);
    const ded = Number(totalDeduction);

    const result = await Department.collection.insertOne({
      departmentCode: departmentCode.toUpperCase().trim(),
      departmentName: departmentName.trim(),
      grossSalary: gross,
      totalDeduction: ded,
      netSalary: gross - ded,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const created = await Department.findById(result.insertedId);

    await logActivity({
      actor: req.user.username,
      actorRole: req.user.role,
      action: "Created department",
      target: departmentCode.toUpperCase(),
      details: `${departmentName} — Gross: ${gross.toLocaleString()} RWF`,
      category: "department",
    });

    const io = req.app.get("io");
    if (req.user.role === "hr") {
      const admins = await User.find({ role: "admin" }).select("username");
      const notifs = admins.map((a) => ({
        recipient: a.username,
        type: "system",
        title: `🏢 HR created department: ${departmentName}`,
        body: `${req.user.username} created department ${departmentCode.toUpperCase()} with gross salary ${gross.toLocaleString()} RWF`,
        read: false,
        allowReplies: true,
        sender: req.user.username,
        senderRole: "hr",
        metadata: { action: "create_department" },
        createdAt: new Date(),
        updatedAt: new Date(),
      }));
      if (notifs.length) await Notification.collection.insertMany(notifs);
      if (io) {
        admins.forEach((a) => {
          io.to(`user_${a.username}`).emit("new_notification", {
            title: `🏢 HR created department`,
            body: `${req.user.username} created ${departmentCode.toUpperCase()}`,
          });
        });
      }
    }

    res.status(201).json({ success: true, message: "Department created.", data: created });
  } catch (error) { next(error); }
};

const updateDepartment = async (req, res, next) => {
  try {
    const dept = await Department.findById(req.params.id);
    if (!dept) return res.status(404).json({ success: false, message: "Not found." });

    const { departmentName, grossSalary, totalDeduction } = req.body;
    const newGross = grossSalary !== undefined ? Number(grossSalary) : dept.grossSalary;
    const newDed = totalDeduction !== undefined ? Number(totalDeduction) : dept.totalDeduction;

    if (newDed >= newGross) {
      return res.status(400).json({ success: false, message: "Deduction must be less than gross." });
    }

    const changes = [];
    if (departmentName && departmentName !== dept.departmentName)
      changes.push(`Name: ${dept.departmentName} → ${departmentName}`);
    if (grossSalary && Number(grossSalary) !== dept.grossSalary)
      changes.push(`Gross: ${dept.grossSalary.toLocaleString()} → ${Number(grossSalary).toLocaleString()}`);

    const updated = await Department.findByIdAndUpdate(
      req.params.id,
      {
        ...(departmentName && { departmentName: departmentName.trim() }),
        grossSalary: newGross,
        totalDeduction: newDed,
        netSalary: newGross - newDed,
        updatedAt: new Date(),
      },
      { new: true, runValidators: true }
    );

    /* Notify all employees in this department */
    const employees = await Employee.find({ departmentCode: dept.departmentCode });
    if (employees.length) {
      const io = req.app.get("io");
      const empNotifs = employees.map((e) => ({
        recipient: e.employeeNumber.toLowerCase(),
        type: "system",
        title: `🏢 Your department was updated`,
        body: `${dept.departmentName} department was updated by ${req.user.username}. ${changes.join(", ")}`,
        read: false,
        allowReplies: false,
        sender: req.user.username,
        senderRole: req.user.role,
        metadata: { action: "update_department", departmentCode: dept.departmentCode },
        createdAt: new Date(),
        updatedAt: new Date(),
      }));
      await Notification.collection.insertMany(empNotifs);
      if (io) {
        employees.forEach((e) => {
          io.to(`user_${e.employeeNumber.toLowerCase()}`).emit("new_notification", {
            title: `🏢 Department updated`,
            body: changes.join(", "),
          });
        });
      }
    }

    await logActivity({
      actor: req.user.username,
      actorRole: req.user.role,
      action: "Updated department",
      target: dept.departmentCode,
      details: changes.length ? changes.join(", ") : "Department updated",
      category: "department",
    });

    res.json({ success: true, message: "Department updated.", data: updated });
  } catch (error) { next(error); }
};

const deleteDepartment = async (req, res, next) => {
  try {
    const dept = await Department.findById(req.params.id);
    if (!dept) return res.status(404).json({ success: false, message: "Not found." });

    /* Check if employees in this department */
    const empCount = await Employee.countDocuments({ departmentCode: dept.departmentCode });
    if (empCount > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete department "${dept.departmentCode}" — it has ${empCount} employee(s). Reassign or delete employees first.`,
      });
    }

    await dept.deleteOne();

    await logActivity({
      actor: req.user.username,
      actorRole: req.user.role,
      action: "Deleted department",
      target: dept.departmentCode,
      details: `${dept.departmentName} permanently deleted`,
      category: "department",
    });

    res.json({ success: true, message: "Department deleted.", data: {} });
  } catch (error) { next(error); }
};

module.exports = {
  getAllDepartments, getDepartmentById,
  createDepartment, updateDepartment, deleteDepartment,
};