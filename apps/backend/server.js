import dotenv from "dotenv";
dotenv.config();

import http from "http";
import { Server } from "socket.io";

import app from "./app.js";
import connectDatabase from "./config/database.js";
import { sendFeeReminders } from "./services/feeReminder.service.js";
import User from "./models/User.js";
import { hashPassword } from "./utils/hashPassword.js";
import { allowedOrigins } from "./utils/origins.js";

// Fail fast: tokens cannot be issued or verified safely without these.
for (const name of ["JWT_SECRET", "JWT_REFRESH_SECRET"]) {
  if (!process.env[name] || process.env[name].length < 16) {
    console.error(`Missing or too-short ${name} (use 16+ random characters). Refusing to start.`);
    process.exit(1);
  }
}

const PORT = Number(process.env.PORT || 5000);
const HOST = process.env.HOST || "0.0.0.0";

const server = http.createServer(app);


const BOOTSTRAP_ADMIN_EMAIL = String(process.env.ADMIN_BOOTSTRAP_EMAIL || "admin@rscc.com").trim().toLowerCase();
const IS_PRODUCTION = process.env.NODE_ENV === "production";
// Never fall back to a well-known password in production.
const BOOTSTRAP_ADMIN_PASSWORD = String(
  process.env.ADMIN_BOOTSTRAP_PASSWORD || (IS_PRODUCTION ? "" : "Admin@123")
);

async function ensureBootstrapAdmin() {
  if (!BOOTSTRAP_ADMIN_EMAIL || BOOTSTRAP_ADMIN_PASSWORD.length < 8) {
    console.warn("RSCC bootstrap admin skipped: set ADMIN_BOOTSTRAP_EMAIL and an ADMIN_BOOTSTRAP_PASSWORD of 8+ characters");
    return;
  }

  const existing = await User.findOne({ email: BOOTSTRAP_ADMIN_EMAIL }).select("+password");

  if (!existing) {
    await User.create({
      name: "RSCC Administrator",
      email: BOOTSTRAP_ADMIN_EMAIL,
      password: await hashPassword(BOOTSTRAP_ADMIN_PASSWORD),
      role: "admin",
      status: "active",
      isVerified: true,
      bootstrapAdmin: true,
      academy: "Rising Star Cricket Club",
    });
    console.log(`RSCC bootstrap administrator created: ${BOOTSTRAP_ADMIN_EMAIL}`);
    return;
  }

  // Repair an account that was accidentally created through the player
  // registration flow. The password is reset only for accounts marked as
  // bootstrap admins, so normal user passwords are never overwritten.
  if (!existing.bootstrapAdmin || existing.role !== "admin" || existing.status !== "active") {
    existing.name = "RSCC Administrator";
    existing.role = "admin";
    existing.status = "active";
    existing.isVerified = true;
    existing.bootstrapAdmin = true;
    existing.password = await hashPassword(BOOTSTRAP_ADMIN_PASSWORD);
    existing.pendingPlayerProfile = undefined;
    await existing.save();
    console.log(`RSCC bootstrap administrator repaired: ${BOOTSTRAP_ADMIN_EMAIL}`);
  }
}

const io = new Server(server, {
  cors: {
    origin: allowedOrigins(),
    credentials: true,
  },
});

app.set("io", io);

io.on("connection", (socket) => {
  console.log(`Client Connected : ${socket.id}`);

  socket.on("disconnect", () => {
    console.log(`Client Disconnected : ${socket.id}`);
  });
});

const startServer = async () => {
  try {
    await connectDatabase();
    await ensureBootstrapAdmin();

    await sendFeeReminders().catch((error) => console.error("Initial fee reminder check failed", error));
    setInterval(() => sendFeeReminders().catch((error) => console.error("Fee reminder check failed", error)), 6 * 60 * 60 * 1000);

    server.listen(PORT, HOST, () => {
      console.log("======================================");
      console.log("🚀 RSCC Backend Running");
      console.log(`🌐 Host : ${HOST}`);
      console.log(`🌐 Port : ${PORT}`);
      console.log(`📦 Environment : ${process.env.NODE_ENV || "development"}`);
      console.log("======================================");
    });
  } catch (error) {
    console.error("Failed to start server");
    console.error(error);
    process.exit(1);
  }
};

startServer();
