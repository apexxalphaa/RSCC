import express from "express";
import auth from "../middleware/auth.js";
import authorize from "../middleware/authorize.js";
import validateObjectId from "../middleware/validateObjectId.js";
import {
  createTournament,
  getTournaments,
  getTournamentById,
  updateTournament,
  deleteTournament,
  generateFixtures,
  generateKnockouts,
  getPointsTable,
  recordResult,
} from "../controllers/tournament.controller.js";

const router = express.Router();
const manage = [auth, authorize("admin", "coach")];

router.get("/", auth, getTournaments);
router.post("/", ...manage, createTournament);

router.get("/:id", auth, validateObjectId("id"), getTournamentById);
router.put("/:id", ...manage, validateObjectId("id"), updateTournament);
router.delete("/:id", auth, authorize("admin"), validateObjectId("id"), deleteTournament);

router.get("/:id/points-table", auth, validateObjectId("id"), getPointsTable);
router.post("/:id/fixtures", ...manage, validateObjectId("id"), generateFixtures);
router.post("/:id/knockouts", ...manage, validateObjectId("id"), generateKnockouts);
router.put(
  "/:id/matches/:matchId/result",
  ...manage,
  validateObjectId("id"),
  validateObjectId("matchId"),
  recordResult
);

export default router;
