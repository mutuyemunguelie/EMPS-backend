const Employee = require("../models/Employee");
const Department = require("../models/Department");
const User = require("../models/User");
const Notification = require("../models/Notification");
const PermissionRequest = require("../models/PermissionRequest");
const bcrypt = require("bcryptjs");
const logActivity = require("../utils/logActivity");
const { addUserToGroups } = require("./groupChatController");

/* ── Helpers ── */
const notifyRole = async (io, role, title, body, metadata, actor, actorRole) => {
  const users = await User.find({ role, isActive: true }).select("username");
  const notifs = users.map((u) => ({
    recipient: u.username,
    type: "system",
    title,
    body,
    read: false,
    allowReplies: true,
    sender: actor,
    senderRole: actorRole,
    metadata,
    createdAt: new Date(),
    updatedAt: new Date(),
  }));
  if (notifs.length) await Notification.collection.insertMany(notifs);
  if (io) {
    users.forEach((u) => {
      io.to(`user_${u.username}`).emit("new_notification", {
        title, body, allowReplies: true,
      });
    });
  }
};

const createUserAccountForEmployee = async (employee) => {
  const username = employee.employeeNumber.toLowerCase();

  /* Check if account already exists */
  const existing = await User.findOne({ username });
  if (existing) return existing;

  /* Create account: username = empNumber, password = telephone */
  const salt = await bcrypt.genSalt(10);
  const hashed = await bcrypt.hash(employee.telephone, salt);

  const result = await User.collection.insertOne({
    username,
    password: hashed,
    role: "employee",
    employeeNumber: employee.employeeNumber,
    isActive: true,
    blockedUsers: [],
    permissions: {
      canViewOtherDepts: false,
      canViewAllEmployees: false,
      canCrossDeptChat: false,
    },
    lastSeen: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  return await User.findById(result.insertedId);
};

/* ── CRUD ── */
const getAllEmployees = async (req, res, next) => {
  try {
    const { search, department, gender } = req.query;
    const filter = {};
    if (search) {
      filter.$or = [
        { firstName: { $regex: search, $options: "i" } },
        { lastName: { $regex: search, $options: "i" } },
        { employeeNumber: { $regex: search, $options: "i" } },
        { position: { $regex: search, $options: "i" } },
      ];
    }
    if (department) filter.departmentCode = department.toUpperCase();
    if (gender) filter.gender = gender;
    const employees = await Employee.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, count: employees.length, data: employees });
  } catch (error) { next(error); }
};

const getEmployeeById = async (req, res, next) => {
  try {
    const emp = await Employee.findById(req.params.id);
    if (!emp) return res.status(404).json({ success: false, message: "Not found." });
    res.json({ success: true, data: emp });
  } catch (error) { next(error); }
};

const createEmployee = async (req, res, next) => {
  try {
    const {
      employeeNumber, firstName, lastName, position,
      address, telephone, gender, hiredDate, departmentCode,
    } = req.body;

    /* Validate */
    const required = {
      employeeNumber, firstName, lastName, position,
      address, telephone, gender, hiredDate, departmentCode,
    };
    const missing = Object.entries(required)
      .filter(([, v]) => !v || !String(v).trim())
      .map(([k]) => k);

    if (missing.length) {
      return res.status(400).json({
        success: false,
        message: `Missing: ${missing.join(", ")}`,
      });
    }

    if (!/^\d{10}$/.test(String(telephone).trim())) {
      return res.status(400).json({
        success: false,
        message: "Telephone must be exactly 10 digits.",
      });
    }

    /* Check duplicates */
    const exists = await Employee.findOne({
      employeeNumber: employeeNumber.toUpperCase().trim(),
    });
    if (exists) {
      return res.status(409).json({
        success: false,
        message: `Employee number "${employeeNumber.toUpperCase()}" already exists.`,
      });
    }

    /* Check department */
    const dept = await Department.findOne({
      departmentCode: departmentCode.toUpperCase().trim(),
    });
    if (!dept) {
      return res.status(404).json({
        success: false,
        message: `Department "${departmentCode.toUpperCase()}" not found.`,
      });
    }

    /* Create employee record */
    const employee = await Employee.create({
      employeeNumber: employeeNumber.toUpperCase().trim(),
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      position: position.trim(),
      address: address.trim(),
      telephone: String(telephone).trim(),
      gender,
      hiredDate: new Date(hiredDate),
      departmentCode: departmentCode.toUpperCase().trim(),
    });

    /* Auto-create user account */
    const userAccount = await createUserAccountForEmployee(employee);

    /* Add to groups */
    await addUserToGroups(userAccount.username, "employee");

    const io = req.app.get("io");
    const empUsername = employee.employeeNumber.toLowerCase();

    /* Notify the new employee */
    await Notification.collection.insertOne({
      recipient: empUsername,
      type: "employee_added",
      title: "🎉 Welcome to SmartPark EPMS!",
      body: `Hi ${firstName}! You have been registered as ${position} in ${departmentCode} department by ${req.user.username}.\n\nYour login credentials:\n• Username: ${employee.employeeNumber}\n• Password: ${telephone}\n\nYou can change these from your profile after logging in.`,
      read: false,
      allowReplies: true,
      sender: req.user.username,
      senderRole: req.user.role,
      metadata: {
        employeeId: employee._id,
        employeeNumber: employee.employeeNumber,
        action: "welcome_employee",
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    if (io) {
      io.to(`user_${empUsername}`).emit("new_notification", {
        title: "🎉 You are now an EPMS employee!",
        body: `Welcome ${firstName}! Login with ${employee.employeeNumber}`,
      });
    }

    /* Log activity */
    await logActivity({
      actor: req.user.username,
      actorRole: req.user.role,
      action: "Created employee + user account",
      target: employee.employeeNumber,
      details: `${firstName} ${lastName} → ${departmentCode} as ${position}. Account auto-created.`,
      category: "employee",
    });

    /* Notify admins */
    await notifyRole(
      io, "admin",
      `👤 New employee: ${firstName} ${lastName}`,
      `${req.user.username} added ${employee.employeeNumber} to ${departmentCode}. Position: ${position}. Account auto-created.`,
      { employeeId: employee._id, action: "create_employee" },
      req.user.username, req.user.role
    );

    /* If admin did it, also notify HR */
    if (req.user.role === "admin") {
      await notifyRole(
        io, "hr",
        `👤 Admin added employee: ${firstName} ${lastName}`,
        `Admin ${req.user.username} registered ${employee.employeeNumber} in ${departmentCode}`,
        { employeeId: employee._id },
        req.user.username, "admin"
      );
    }

    res.status(201).json({
      success: true,
      message: `Employee created. Account: ${employee.employeeNumber} / ${telephone}`,
      data: employee,
    });
  } catch (error) { next(error); }
};

const updateEmployee = async (req, res, next) => {
  try {
    const emp = await Employee.findById(req.params.id);
    if (!emp) return res.status(404).json({ success: false, message: "Not found." });

    const {
      firstName, lastName, position, address,
      telephone, gender, hiredDate, departmentCode,
    } = req.body;

    if (telephone && !/^\d{10}$/.test(String(telephone).trim())) {
      return res.status(400).json({ success: false, message: "Telephone must be 10 digits." });
    }

    /* Track changes */
    const changes = [];
    if (firstName && firstName !== emp.firstName)
      changes.push(`Name: ${emp.firstName} → ${firstName}`);
    if (position && position !== emp.position)
      changes.push(`Position: ${emp.position} → ${position}`);
    if (departmentCode && departmentCode.toUpperCase() !== emp.departmentCode)
      changes.push(`Dept: ${emp.departmentCode} → ${departmentCode.toUpperCase()}`);

    const updated = await Employee.findByIdAndUpdate(
      req.params.id,
      {
        ...(firstName && { firstName: firstName.trim() }),
        ...(lastName && { lastName: lastName.trim() }),
        ...(position && { position: position.trim() }),
        ...(address && { address: address.trim() }),
        ...(telephone && { telephone: String(telephone).trim() }),
        ...(gender && { gender }),
        ...(hiredDate && { hiredDate: new Date(hiredDate) }),
        ...(departmentCode && { departmentCode: departmentCode.toUpperCase().trim() }),
      },
      { new: true, runValidators: true }
    );

    const io = req.app.get("io");
    const empUsername = emp.employeeNumber.toLowerCase();

    /* Notify employee */
    await Notification.collection.insertOne({
      recipient: empUsername,
      type: "system",
      title: "✏️ Your profile was updated",
      body: `${req.user.username} updated your profile. ${changes.length ? changes.join(", ") : "General info updated."}`,
      read: false,
      allowReplies: true,
      sender: req.user.username,
      senderRole: req.user.role,
      metadata: { action: "update_employee", employeeId: emp._id },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    if (io) {
      io.to(`user_${empUsername}`).emit("new_notification", {
        title: `✏️ Profile updated by ${req.user.username}`,
        body: changes.length ? changes.join(", ") : "Info updated",
      });
    }

    await logActivity({
      actor: req.user.username,
      actorRole: req.user.role,
      action: "Updated employee",
      target: emp.employeeNumber,
      details: changes.length ? changes.join(", ") : "Profile updated",
      category: "employee",
    });

    /* Notify admins */
    await notifyRole(
      io, "admin",
      `✏️ Employee updated: ${emp.firstName} ${emp.lastName}`,
      `${req.user.username} updated ${emp.employeeNumber}. ${changes.length ? changes.join(", ") : "General update"}`,
      { employeeId: emp._id, action: "update_employee" },
      req.user.username, req.user.role
    );

    if (req.user.role === "admin") {
      await notifyRole(io, "hr",
        `✏️ Admin updated: ${emp.firstName} ${emp.lastName}`,
        `Admin ${req.user.username} updated ${emp.employeeNumber}`,
        { employeeId: emp._id },
        req.user.username, "admin"
      );
    }

    res.json({ success: true, data: updated });
  } catch (error) { next(error); }
};

const deleteEmployee = async (req, res, next) => {
  try {
    const emp = await Employee.findById(req.params.id);
    if (!emp) return res.status(404).json({ success: false, message: "Not found." });

    const io = req.app.get("io");

    /* HR needs permission */
    if (req.user.role === "hr") {
      const approved = await PermissionRequest.findOne({
        requestedBy: req.user.username,
        type: "delete_user",
        targetUser: emp.employeeNumber,
        status: "approved",
      });

      if (!approved) {
        /* Check if already pending */
        const pending = await PermissionRequest.findOne({
          requestedBy: req.user.username,
          type: "delete_user",
          targetUser: emp.employeeNumber,
          status: "pending",
        });

        if (pending) {
          return res.status(202).json({
            success: false,
            pending: true,
            message: "Delete request already pending. Waiting for admin.",
          });
        }

        /* Create request */
        await PermissionRequest.create({
          requestedBy: req.user.username,
          requestedByRole: "hr",
          type: "delete_user",
          targetUser: emp.employeeNumber,
          details: `Delete ${emp.firstName} ${emp.lastName} (${emp.employeeNumber}), ${emp.position} in ${emp.departmentCode}`,
        });

        /* Notify admins */
        await notifyRole(
          io, "admin",
          `🗑️ Delete Request: ${emp.firstName} ${emp.lastName}`,
          `HR "${req.user.username}" wants to delete ${emp.employeeNumber} (${emp.position}, ${emp.departmentCode}). Go to Permission Portal to approve or decline.`,
          {
            action: "delete_request",
            employeeNumber: emp.employeeNumber,
            employeeName: `${emp.firstName} ${emp.lastName}`,
          },
          req.user.username, "hr"
        );

        await logActivity({
          actor: req.user.username,
          actorRole: "hr",
          action: "Requested employee deletion",
          target: emp.employeeNumber,
          details: `Awaiting admin approval for ${emp.firstName} ${emp.lastName}`,
          category: "employee",
        });

        return res.status(202).json({
          success: false,
          pending: true,
          message: "Delete request sent to admin. You will be notified once decided.",
        });
      }

      /* Clean up used permission */
      await approved.deleteOne();
    }

    /* Proceed with deletion */
    const empUsername = emp.employeeNumber.toLowerCase();
    await emp.deleteOne();

    /* Deactivate user account */
    await User.updateOne(
      { employeeNumber: emp.employeeNumber },
      { isActive: false }
    );

    /* Force logout */
    if (io) {
      io.to(`user_${empUsername}`).emit("force_logout", {
        reason: "Your employee account has been removed from the system.",
      });
    }

    await logActivity({
      actor: req.user.username,
      actorRole: req.user.role,
      action: "Deleted employee",
      target: emp.employeeNumber,
      details: `${emp.firstName} ${emp.lastName} removed from ${emp.departmentCode}`,
      category: "employee",
    });

    await notifyRole(
      io, "admin",
      `🗑️ Employee deleted: ${emp.firstName} ${emp.lastName}`,
      `${emp.employeeNumber} permanently deleted by ${req.user.username}`,
      { action: "delete_employee", employeeNumber: emp.employeeNumber },
      req.user.username, req.user.role
    );

    if (req.user.role === "admin") {
      await notifyRole(io, "hr",
        `🗑️ Admin deleted: ${emp.firstName} ${emp.lastName}`,
        `Admin ${req.user.username} deleted ${emp.employeeNumber}`,
        { action: "delete_employee" },
        req.user.username, "admin"
      );
    }

    res.json({ success: true, message: "Employee deleted.", data: {} });
  } catch (error) { next(error); }
};

module.exports = {
  getAllEmployees, getEmployeeById,
  createEmployee, updateEmployee, deleteEmployee,
};