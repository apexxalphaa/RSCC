import mongoose from "mongoose";
import Match from "../models/Match.js";
import MatchEvent from "../models/MatchEvent.js";
import Player from "../models/Player.js";
import Team from "../models/Team.js";
import generateMatchNumber from "../utils/generateMatchNumber.js";
import generateTeamCode from "../utils/generateTeamCode.js";
import { cleanNames, shortNameOf } from "../utils/quickNames.js";

const httpError = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const key = (s) => String(s).trim().toLowerCase();

/** One-off players: not part of the academy roster (academyStatus "Guest"), but fully usable in scoring and stats. */
async function createGuests(names, userId) {
  return Player.insertMany(names.map((fullName) => ({ fullName, academyStatus: "Guest", createdBy: userId })));
}

async function nameTaken(team, names) {
  const existing = await Player.find({ _id: { $in: team.players } }).select("fullName");
  const have = new Set(existing.map((p) => key(p.fullName)));
  return names.find((n) => have.has(key(n)));
}

/**
 * Two phases so a rejected request never leaves half-created teams or players:
 *  1. plan: read-only validation of a side (existing team, or a typed name that may match one)
 *  2. commit: only after BOTH sides planned cleanly and are different teams
 */
async function planSide(side, label) {
  const names = cleanNames(side?.players);
  let team = null;
  if (side?.teamId) {
    if (!mongoose.isValidObjectId(side.teamId)) throw httpError(400, `${label}: invalid team`);
    team = await Team.findById(side.teamId);
    if (!team) throw httpError(404, `${label}: team not found`);
  } else {
    const name = String(side?.name || "").trim();
    if (name.length < 2) throw httpError(400, `${label}: enter a team name or pick an existing team`);
    // a typed name that already exists simply reuses that team (team names are unique)
    team = await Team.findOne({ name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") });
    if (!team) return { team: null, name, names };
  }
  const clash = await nameTaken(team, names);
  if (clash) throw httpError(400, `${label}: ${clash} is already in ${team.name}`);
  return { team, name: team.name, names };
}

async function commitSide(plan, userId) {
  const players = plan.names.length ? await createGuests(plan.names, userId) : [];
  if (plan.team) {
    if (players.length) { plan.team.players.push(...players.map((p) => p._id)); await plan.team.save(); }
    return plan.team;
  }
  return Team.create({
    name: plan.name, shortName: shortNameOf(plan.name), category: "Visitor",
    teamCode: `${generateTeamCode("Visitor", plan.name)}-${Date.now().toString(36).slice(-4).toUpperCase()}`,
    players: players.map((p) => p._id),
  });
}

/** Create a standalone (no tournament) match, with teams and players created on the fly. */
export async function createQuickMatch(input, userId) {
  const overs = Number(input?.overs ?? 20);
  if (!Number.isInteger(overs) || overs < 1 || overs > 50) throw httpError(400, "Overs must be a whole number from 1 to 50");
  const homePlan = await planSide(input?.home, "Home team");
  const awayPlan = await planSide(input?.away, "Away team");
  const sameExisting = homePlan.team && awayPlan.team && String(homePlan.team._id) === String(awayPlan.team._id);
  const sameNew = !homePlan.team && !awayPlan.team && key(homePlan.name) === key(awayPlan.name);
  if (sameExisting || sameNew) throw httpError(400, "A team cannot play itself");

  const home = await commitSide(homePlan, userId);
  const away = await commitSide(awayPlan, userId);
  const match = await Match.create({
    matchNumber: generateMatchNumber(), matchType: "Friendly", status: "Draft", createdBy: userId,
    teams: { home: home._id, away: away._id },
    details: { overs, venue: String(input?.venue || "").slice(0, 120), ground: String(input?.venue || "").slice(0, 120), matchDate: input?.matchDate ? new Date(input.matchDate) : new Date() },
  });
  return { match, home, away };
}

/** Add one-off players to one side of an unscored match (inline in the scoring setup). */
export async function addMatchPlayers(matchId, side, rawNames, userId) {
  if (!["home", "away"].includes(side)) throw httpError(400, "side must be home or away");
  const names = cleanNames(rawNames);
  if (!names.length) throw httpError(400, "Enter at least one player name");
  const match = await Match.findById(matchId);
  if (!match) throw httpError(404, "Match not found");
  if (!["Draft", "Ready"].includes(match.status) || (await MatchEvent.exists({ match: matchId }))) {
    throw httpError(409, "Players can only be added before scoring starts");
  }
  const team = await Team.findById(match.teams[side]);
  if (!team) throw httpError(404, "Team not found");
  const clash = await nameTaken(team, names);
  if (clash) throw httpError(400, `${clash} is already in ${team.name}`);
  const created = await createGuests(names, userId);
  team.players.push(...created.map((p) => p._id));
  await team.save();
  return created.map((p) => String(p._id));
}
