import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import morgan from "morgan";

import authRoutes from "./routes/auth.routes.js";
import teamRoutes from "./routes/team.routes.js";
import matchRoutes from "./routes/match.routes.js";
import matchSetupRoutes from "./routes/matchSetup.routes.js";
import scoringRoutes from "./routes/scoring.routes.js";
import playerRoutes from "./routes/player.routes.js";
import attendanceRoutes from "./routes/attendance.routes.js";
import equipmentRoutes from "./routes/equipment.routes.js";
import tournamentRoutes from "./routes/tournament.routes.js";
import statisticsRoutes from "./routes/statistics.routes.js";
import analyticsRoutes from "./routes/analytics.routes.js";
import eventRoutes from "./routes/event.routes.js";
import announcementRoutes from "./routes/announcement.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import coachRoutes from "./routes/coach.routes.js";
import feeRoutes from "./routes/fee.routes.js";
import reportRoutes from "./routes/report.routes.js";
import publicSiteContentRoutes from "./routes/publicSiteContent.routes.js";
import { allowedOrigins } from "./utils/origins.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";

const app = express();
app.set("trust proxy", 1);

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

app.use(
  cors({
    origin: allowedOrigins(),
    credentials: true,
  })
);

app.use(express.json({ limit: "20mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many attempts. Please try again later." },
});

app.get("/", (req, res) => {
  res.json({
    success: true,
    application: "RSCC Backend",
    version: "1.0.0",
    status: "Running",
    timestamp: new Date().toISOString(),
  });
});

app.get("/health", (req, res) => {
  res.json({
    success: true,
    status: "Healthy",
    uptime: process.uptime(),
  });
});

app.get("/api/v1", (req, res) => {
  res.json({
    success: true,
    message: "RSCC API Running",
  });
});

app.use("/api/v1/auth", authLimiter, authRoutes);
app.use("/api/v1/teams", teamRoutes);
app.use("/api/v1/matches", matchRoutes);
app.use("/api/v1/match-setup", matchSetupRoutes);
app.use("/api/v1/scoring", scoringRoutes);
app.use("/api/v1/players", playerRoutes);
app.use("/api/v1/attendance", attendanceRoutes);
app.use("/api/v1/equipment", equipmentRoutes);
app.use("/api/v1/tournaments", tournamentRoutes);
app.use("/api/v1/stats", statisticsRoutes);
app.use("/api/v1/analytics", analyticsRoutes);
app.use("/api/v1/events", eventRoutes);
app.use("/api/v1/announcements", announcementRoutes);
app.use("/api/v1/notifications", notificationRoutes);
app.use("/api/v1/coaches", coachRoutes);
app.use("/api/v1/fees", feeRoutes);
app.use("/api/v1/reports", reportRoutes);
app.use("/api/v1/public-content", publicSiteContentRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
