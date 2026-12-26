import express from "express";
import auth from "../middleware/auth.js";
import validateObjectId from "../middleware/validateObjectId.js";
import { getPlayerProfile, getPlayerStats } from "../controllers/statistics.controller.js";

const router = express.Router();

// Read-only and derived from scoring logs; any signed-in member may view.
router.get("/players", auth, getPlayerStats);
router.get("/players/:playerId", auth, validateObjectId("playerId"), getPlayerProfile);

export default router;
