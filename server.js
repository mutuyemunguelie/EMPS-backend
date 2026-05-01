require("dotenv").config();

const express   = require("express");
const cors      = require("cors");
const http      = require("http");
const { Server} = require("socket.io");
const connectDB = require("./config/db");
const { errorHandler, notFound } = require("./middleware/errorMiddleware");

connectDB();

const app    = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin:  ["http://localhost:3000", "http://127.0.0.1:3000"],
    methods: ["GET", "POST"],
    credentials: true,
  },
});

app.set("io", io);

const onlineUsers = new Map();

io.on("connection", (socket) => {
  socket.on("join", (username) => {
    if (!username) return;
    const key = username.toLowerCase();
    socket.join(`user_${key}`);
    onlineUsers.set(key, socket.id);
    io.emit("online_users", Array.from(onlineUsers.keys()));
  });

  socket.on("join_group", (groupId) => {
    if (groupId) socket.join(`group_${groupId}`);
  });

  socket.on("leave_group", (groupId) => {
    if (groupId) socket.leave(`group_${groupId}`);
  });

  socket.on("typing", ({ sender, receiver }) => {
    io.to(`user_${receiver}`).emit("user_typing", { sender });
  });

  socket.on("stop_typing", ({ sender, receiver }) => {
    io.to(`user_${receiver}`).emit("user_stop_typing", { sender });
  });

  socket.on("group_typing", ({ sender, groupId }) => {
    socket.to(`group_${groupId}`).emit("group_user_typing", { sender, groupId });
  });

  socket.on("group_stop_typing", ({ sender, groupId }) => {
    socket.to(`group_${groupId}`).emit("group_user_stop_typing", { sender, groupId });
  });

  socket.on("disconnect", () => {
    for (const [u, sid] of onlineUsers.entries()) {
      if (sid === socket.id) { onlineUsers.delete(u); break; }
    }
    io.emit("online_users", Array.from(onlineUsers.keys()));
  });
});

app.use(cors({
  origin:         ["http://localhost:3000", "http://127.0.0.1:3000"],
  methods:        ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials:    true,
}));

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

/* ── Health check ── */
app.get("/", (req, res) =>
  res.json({ success: true, message: "EPMS API running" })
);

/* ── DEBUG: No auth needed ── */
app.get("/api/test-users", async (req, res) => {
  try {
    const User     = require("./models/User");
    const Employee = require("./models/Employee");
    const users     = await User.find({}).select("-password");
    const employees = await Employee.find({});
    res.json({
      userCount:     users.length,
      employeeCount: employees.length,
      users:         users.map((u) => ({ username: u.username, role: u.role, isActive: u.isActive })),
      employees:     employees.map((e) => ({ number: e.employeeNumber, name: `${e.firstName} ${e.lastName}` })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ── Routes ── */
app.use("/api/auth",          require("./routes/authRoutes"));
app.use("/api/departments",   require("./routes/departmentRoutes"));
app.use("/api/employees",     require("./routes/employeeRoutes"));
app.use("/api/salaries",      require("./routes/salaryRoutes"));
app.use("/api/messages",      require("./routes/messageRoutes"));
app.use("/api/notifications", require("./routes/notificationRoutes"));
app.use("/api/announcements", require("./routes/announcementRoutes"));
app.use("/api/blocks",        require("./routes/blockRoutes"));
app.use("/api/suggestions",   require("./routes/suggestionRoutes"));
app.use("/api/permissions",   require("./routes/permissionRoutes"));
app.use("/api/settings",      require("./routes/settingsRoutes"));
app.use("/api/activity",      require("./routes/activityRoutes"));
app.use("/api/groups",        require("./routes/groupChatRoutes"));

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

server.on("error", (error) => {
  if (error.syscall !== "listen") throw error;

  const bind = typeof PORT === "string" ? `Pipe ${PORT}` : `Port ${PORT}`;
  if (error.code === "EADDRINUSE") {
    console.error(`${bind} is already in use. Please stop the process using that port or use a different PORT.`);
    process.exit(1);
  }

  throw error;
});

const gracefulShutdown = () => {
  console.log("Shutting down server...");
  server.close(() => process.exit(0));
};

process.on("SIGINT", gracefulShutdown);
process.on("SIGTERM", gracefulShutdown);

server.listen(PORT, async () => {
  console.log(`\n🚀 EPMS Server: http://localhost:${PORT}`);
  console.log(`📦 DB: EPMS1 | 🔌 Socket.IO: ON\n`);
  try {
    const { ensureGlobalGroup } = require("./controllers/groupChatController");
    await ensureGlobalGroup();
    console.log("✅ Global group ready");
  } catch (e) {
    console.log("⚠ Group init:", e.message);
  }
});