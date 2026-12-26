import express from "express";
import auth from "../middleware/auth.js";
import authorize from "../middleware/authorize.js";
import validateObjectId from "../middleware/validateObjectId.js";
import { attendance, listMatches, matchDetail, teams } from "../controllers/analytics.controller.js";

const router = express.Router();

// Match and team analytics come from public scoring data: any signed-in member.
router.get("/matches", auth, listMatches);
router.get("/matches/:matchId", auth, validateObjectId("matchId"), matchDetail);
router.get("/teams", auth, teams);
// Attendance is personal data about other people: staff only.
router.get("/attendance", auth, authorize("admin", "coach"), attendance);

export default router;
