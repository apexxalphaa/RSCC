import express from "express";
import auth from "../middleware/auth.js";
import authorize from "../middleware/authorize.js";
import validateObjectId from "../middleware/validateObjectId.js";
import { addEvent, addEventBatch, addPlayers, createQuickMatch, getScoring, saveSetup } from "../controllers/scoring.controller.js";

const router = express.Router();
const manage = [auth, authorize("admin", "coach")];
const matchId = validateObjectId("matchId");

router.post("/quick-match", ...manage, createQuickMatch);
router.get("/:matchId", auth, matchId, getScoring);
router.post("/:matchId/players", ...manage, matchId, addPlayers);
router.put("/:matchId/setup", ...manage, matchId, saveSetup);
router.post("/:matchId/events/batch", ...manage, matchId, addEventBatch);
router.post("/:matchId/events", ...manage, matchId, addEvent);

export default router;
