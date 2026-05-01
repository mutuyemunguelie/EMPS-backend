const jwt      = require("jsonwebtoken");
const bcrypt   = require("bcryptjs");
const User     = require("../models/User");
const Employee = require("../models/Employee");
const logActivity = require("../utils/logActivity");
const { addUserToGroups } = require("./groupChatController");

const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || "8h",
  });

/* ─────────────────────────────────────
   LOGIN
───────────────────────────────────── */
const login = async (req, res, next) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: "Username and password required.",
      });
    }

    const user = await User.findOne({
      username: username.toLowerCase().trim(),
    }).select("+password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Account not found. Contact HR or Admin.",
      });
    }

    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: "Account deactivated. Contact admin.",
      });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Incorrect password.",
      });
    }

    user.lastSeen = new Date();
    await user.save();
    await addUserToGroups(user.username, user.role);

    const token = generateToken(user._id);

    const response = {
      token,
      username:      user.username,
      role:          user.role,
      id:            user._id,
      permissions:   user.permissions,
      employeeNumber: user.employeeNumber,
    };

    if (user.role === "employee" && user.employeeNumber) {
      const emp = await Employee.findOne({ employeeNumber: user.employeeNumber });
      if (emp) {
        response.employeeData = {
          firstName:      emp.firstName,
          lastName:       emp.lastName,
          position:       emp.position,
          departmentCode: emp.departmentCode,
          address:        emp.address,
          telephone:      emp.telephone,
          gender:         emp.gender,
        };
      }
    }

    res.json({ success: true, data: response });
  } catch (error) { next(error); }
};

/* ─────────────────────────────────────
   LOGOUT
───────────────────────────────────── */
const logout = (req, res) =>
  res.json({ success: true, message: "Logged out." });

/* ─────────────────────────────────────
   GET ME
───────────────────────────────────── */
const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select("-password");
    if (!user) return res.status(404).json({ success: false, message: "Not found." });

    const result = user.toObject();
    if (user.employeeNumber) {
      const emp = await Employee.findOne({ employeeNumber: user.employeeNumber });
      if (emp) result.employeeData = emp.toObject();
    }

    res.json({ success: true, data: result });
  } catch (error) { next(error); }
};

/* ─────────────────────────────────────
   REGISTER (admin/hr only)
───────────────────────────────────── */
const register = async (req, res, next) => {
  try {
    const { username, password, role } = req.body;
    if (!username || !password) {
      return res.status(400).json({ success: false, message: "All fields required." });
    }
    if (password.length < 4) {
      return res.status(400).json({ success: false, message: "Min 4 characters." });
    }
    if (role === "employee") {
      return res.status(400).json({
        success: false,
        message: "Employee accounts are auto-created when HR adds you as employee.",
      });
    }

    const exists = await User.findOne({ username: username.toLowerCase().trim() });
    if (exists) {
      return res.status(409).json({ success: false, message: "Username already taken." });
    }

    const salt   = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(password, salt);

    const result = await User.collection.insertOne({
      username:      username.toLowerCase().trim(),
      password:      hashed,
      role:          role || "hr",
      employeeNumber: null,
      isActive:      true,
      blockedUsers:  [],
      permissions: {
        canViewOtherDepts:   false,
        canViewAllEmployees: false,
        canCrossDeptChat:    false,
      },
      lastSeen:  new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await addUserToGroups(username.toLowerCase().trim(), role || "hr");

    const token = generateToken(result.insertedId);
    res.status(201).json({
      success: true,
      data: {
        token,
        username: username.toLowerCase().trim(),
        role: role || "hr",
        id: result.insertedId,
      },
    });
  } catch (error) { next(error); }
};

/* ─────────────────────────────────────
   CHANGE PASSWORD
───────────────────────────────────── */
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: "Both passwords required." });
    }
    if (newPassword.length < 4) {
      return res.status(400).json({ success: false, message: "Min 4 characters." });
    }

    const user = await User.findById(req.user._id).select("+password");
    const ok   = await user.matchPassword(currentPassword);
    if (!ok) {
      return res.status(401).json({ success: false, message: "Wrong current password." });
    }

    const salt   = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    await user.save();

    res.json({ success: true, message: "Password changed successfully." });
  } catch (error) { next(error); }
};

/* ─────────────────────────────────────
   GET ALL USERS (admin panel)
───────────────────────────────────── */
const getAllUsers = async (req, res, next) => {
  try {
    const { role } = req.query;
    const filter = {};
    if (role) filter.role = role;
    const users = await User.find(filter).select("-password").sort({ createdAt: -1 });
    res.json({ success: true, count: users.length, data: users });
  } catch (error) { next(error); }
};

/* ─────────────────────────────────────
   GET ALL MESSAGEABLE USERS
   Returns: system users + unregistered employees
   Used by: Messages page sidebar
───────────────────────────────────── */
const getAllMessageableUsers = async (req, res, next) => {
  try {
    const me = req.user.username;

    /* 1. All user accounts in DB */
    const systemUsers = await User.find({}).select("-password").lean();

    /* 2. All employees in DB */
    const employees = await Employee.find({}).lean();

    /* 3. Which usernames already have accounts */
    const accountSet = new Set(systemUsers.map((u) => u.username.toLowerCase()));

    /* 4. Employees with NO account yet → create virtual entry */
    const unregistered = employees
      .filter((emp) => !accountSet.has(emp.employeeNumber.toLowerCase()))
      .map((emp) => ({
        _id:            emp._id.toString(),
        username:       emp.employeeNumber.toLowerCase(),
        role:           "employee",
        employeeNumber: emp.employeeNumber,
        firstName:      emp.firstName,
        lastName:       emp.lastName,
        position:       emp.position,
        departmentCode: emp.departmentCode,
        isActive:       true,
        noAccount:      true,
        permissions:    {},
        createdAt:      emp.createdAt,
      }));

    /* 5. Enrich system users with employee data */
    const enriched = systemUsers.map((u) => {
      if (u.employeeNumber) {
        const emp = employees.find(
          (e) => e.employeeNumber === u.employeeNumber
        );
        if (emp) {
          return {
            ...u,
            firstName:      emp.firstName,
            lastName:       emp.lastName,
            position:       emp.position,
            departmentCode: emp.departmentCode,
          };
        }
      }
      return u;
    });

    /* 6. Merge all — exclude self */
    const all = [...enriched, ...unregistered].filter(
      (u) => u.username.toLowerCase() !== me.toLowerCase()
    );

    /* 7. Sort by role */
    const roleOrder = { admin: 0, hr: 1, employee: 2 };
    all.sort((a, b) => (roleOrder[a.role] || 2) - (roleOrder[b.role] || 2));

    console.log(`✅ [/api/auth/messageable] caller=${me} returning=${all.length} users`);

    res.json({ success: true, count: all.length, data: all });
  } catch (error) {
    console.error("❌ getAllMessageableUsers error:", error.message);
    next(error);
  }
};

/* ─────────────────────────────────────
   TOGGLE USER STATUS
───────────────────────────────────── */
const toggleUserStatus = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: "Not found." });

    user.isActive = !user.isActive;
    await user.save();

    if (!user.isActive) {
      const io = req.app.get("io");
      if (io) {
        io.to(`user_${user.username}`).emit("force_logout", {
          reason: "Account deactivated by admin.",
        });
      }
    }

    await logActivity({
      actor:     req.user.username,
      actorRole: req.user.role,
      action:    user.isActive ? "Activated user" : "Deactivated user",
      target:    user.username,
      category:  "user",
    });

    res.json({ success: true, data: user });
  } catch (error) { next(error); }
};

/* ─────────────────────────────────────
   DELETE USER
───────────────────────────────────── */
const deleteUser = async (req, res, next) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ success: false, message: "Admin only." });
    }

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: "Not found." });

    const io = req.app.get("io");
    if (io) {
      io.to(`user_${user.username}`).emit("force_logout", {
        reason: "Your account has been deleted.",
      });
    }

    await logActivity({
      actor:     req.user.username,
      actorRole: "admin",
      action:    "Deleted user",
      target:    user.username,
      details:   `Role: ${user.role}`,
      category:  "user",
    });

    await user.deleteOne();
    res.json({ success: true, message: "User deleted." });
  } catch (error) { next(error); }
};

/* ─────────────────────────────────────
   UPDATE PERMISSIONS
───────────────────────────────────── */
const updatePermissions = async (req, res, next) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ success: false, message: "Admin only." });
    }

    const { permissions } = req.body;
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { permissions },
      { new: true }
    );
    if (!user) return res.status(404).json({ success: false, message: "Not found." });

    const io = req.app.get("io");
    if (io) {
      io.to(`user_${user.username}`).emit("permissions_updated", user.permissions);
    }

    await logActivity({
      actor:     req.user.username,
      actorRole: "admin",
      action:    "Updated permissions",
      target:    user.username,
      category:  "user",
    });

    res.json({ success: true, data: user });
  } catch (error) { next(error); }
};

module.exports = {
  login, logout, getMe, register, changePassword,
  getAllUsers, getAllMessageableUsers,
  toggleUserStatus, deleteUser, updatePermissions,
};