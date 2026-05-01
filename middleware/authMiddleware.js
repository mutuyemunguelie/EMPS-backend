const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Employee = require("../models/Employee");

const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization?.startsWith("Bearer ")) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token) {
    return res.status(401).json({ success: false, message: "Not authorized." });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.isEmployee) {
      const emp = await Employee.findById(decoded.id);
      if (!emp) return res.status(401).json({ success: false, message: "Employee not found." });
      req.user = {
        _id: emp._id,
        username: emp.employeeNumber,
        role: "employee",
        isEmployee: true,
        employeeData: emp,
      };
    } else {
      const user = await User.findById(decoded.id).select("-password");
      if (!user) return res.status(401).json({ success: false, message: "User not found." });
      if (!user.isActive) return res.status(401).json({ success: false, message: "Account deactivated." });
      req.user = user;
    }

    next();
  } catch {
    return res.status(401).json({ success: false, message: "Invalid token." });
  }
};

const adminOnly = (req, res, next) => {
  if (req.user?.role !== "admin") {
    return res.status(403).json({ success: false, message: "Admin access required." });
  }
  next();
};

const hrOrAdmin = (req, res, next) => {
  if (!["admin", "hr"].includes(req.user?.role)) {
    return res.status(403).json({ success: false, message: "HR or Admin access required." });
  }
  next();
};

module.exports = { protect, adminOnly, hrOrAdmin };