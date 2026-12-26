import mongoose from "mongoose";
import Tournament from "../models/Tournament.js";
import Match from "../models/Match.js";
import Team from "../models/Team.js";
import MatchEvent from "../models/MatchEvent.js";
import { loadScoredState } from "./matchState.js";
import { resultFromScoring } from "../utils/scoredResult.js";
import generateMatchNumber from "../utils/generateMatchNumber.js";
import {
  computePointsTable,
  generateKnockoutSlots,
  generateRoundRobin,
  KNOCKOUT_STAGES,
  nextKnockoutSlot,
  validateResult,
} from "../utils/tournamentEngine.js";

const httpError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const TEAM_FIELDS = "name shortName category logo";
const KNOCKOUT_ORDER = ["quarterfinal", "semifinal", "final"];
const DAY_MS = 24 * 60 * 60 * 1000;

const EDITABLE = ["name", "season", "description", "venue", "startDate", "endDate", "status",
  "roundIntervalDays", "pointsRules"];
const STRUCTURAL = ["format", "teams", "legs", "overs", "qualifiers"];

const pick = (source, keys) =>
  Object.fromEntries(keys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]]));

const findTournament = async (id) => {
  const tournament = await Tournament.findById(id);
  if (!tournament) throw httpError(404, "Tournament not found");
  return tournament;
};

const matchesOf = (tournamentId) =>
  Match.find({ tournament: tournamentId })
    .populate("teams.home teams.away result.winner", TEAM_FIELDS)
    .sort({ round: 1, stage: 1, bracketPosition: 1, "details.matchDate": 1 });

const uniqueMatchNumbers = (count) => {
  const numbers = new Set();
  while (numbers.size < count) numbers.add(generateMatchNumber());
  return [...numbers];
};

const buildMatchDocs = (tournament, fixtures, userId) => {
  const numbers = uniqueMatchNumbers(fixtures.length);
  return fixtures.map((fixture, index) => ({
    matchNumber: numbers[index],
    matchType: fixture.stage === "league" ? "League" : "Knockout",
    status: fixture.home && fixture.away ? "Ready" : "Draft",
    details: {
      ground: tournament.venue,
      venue: tournament.venue,
      overs: tournament.overs,
      matchDate: fixture.date,
    },
    teams: { home: fixture.home || undefined, away: fixture.away || undefined },
    tournament: tournament._id,
    stage: fixture.stage,
    round: fixture.round,
    bracketPosition: fixture.position,
    createdBy: userId,
  }));
};

const scheduleDate = (tournament, offsetDays) => {
  if (!tournament.startDate) return undefined;
  return new Date(tournament.startDate.getTime() + offsetDays * tournament.roundIntervalDays * DAY_MS);
};

/* ---------------------------------------------------------------- CRUD */

export async function createTournament(input, userId) {
  const name = String(input.name || "").trim();
  if (!name) throw httpError(400, "Tournament name is required");

  const format = input.format || "league_knockout";
  const teamIds = [...new Set((input.teams || []).map(String))];
  if (teamIds.some((teamId) => !mongoose.isValidObjectId(teamId))) throw httpError(400, "One or more selected teams are invalid");
  if (teamIds.length < 2) throw httpError(400, "Select at least two teams");
  const found = await Team.countDocuments({ _id: { $in: teamIds } });
  if (found !== teamIds.length) throw httpError(400, "One or more selected teams do not exist");

  const qualifiers = Number(input.qualifiers) || 4;
  if (format !== "round_robin") {
    const limit = format === "knockout" ? teamIds.length : qualifiers;
    if (!KNOCKOUT_STAGES[limit]) {
      throw httpError(400, format === "knockout"
        ? "A pure knockout needs exactly 2, 4 or 8 teams"
        : "Qualifiers must be 2, 4 or 8");
    }
    if (format === "league_knockout" && qualifiers > teamIds.length) {
      throw httpError(400, "Qualifiers cannot exceed the number of teams");
    }
  }

  const start = input.startDate ? new Date(input.startDate) : undefined;
  const end = input.endDate ? new Date(input.endDate) : undefined;
  if (start && end && end < start) throw httpError(400, "End date cannot be before the start date");

  return Tournament.create({
    ...pick(input, ["season", "description", "venue", "overs", "legs", "roundIntervalDays", "pointsRules"]),
    name, format, qualifiers, teams: teamIds, startDate: start, endDate: end, createdBy: userId,
  });
}

export async function listTournaments({ status } = {}) {
  const filter = status ? { status } : {};
  return Tournament.find(filter)
    .populate("teams champion", TEAM_FIELDS)
    .sort({ startDate: -1, createdAt: -1 });
}

export async function updateTournament(id, input) {
  const tournament = await findTournament(id);
  const hasFixtures = (await Match.countDocuments({ tournament: id })) > 0;

  const structural = STRUCTURAL.filter((key) => input[key] !== undefined);
  if (hasFixtures && structural.length) {
    throw httpError(409, `Fixtures already exist, so ${structural.join(", ")} can no longer be changed`);
  }
  if (input.status && !["upcoming", "ongoing", "completed"].includes(input.status)) {
    throw httpError(400, "Invalid status");
  }

  Object.assign(tournament, pick(input, EDITABLE), pick(input, STRUCTURAL));
  if (tournament.endDate && tournament.startDate && tournament.endDate < tournament.startDate) {
    throw httpError(400, "End date cannot be before the start date");
  }
  await tournament.save();

  // Venue is inherited by fixtures that have not been played yet.
  if (input.venue !== undefined) {
    await Match.updateMany(
      { tournament: id, status: { $in: ["Draft", "Ready"] } },
      { $set: { "details.venue": tournament.venue, "details.ground": tournament.venue } }
    );
  }
  return tournament;
}

export async function deleteTournament(id) {
  await findTournament(id);
  if (await Match.exists({ tournament: id, status: "Live" })) {
    throw httpError(409, "A match in this tournament is live. Finish or abandon it first.");
  }
  const matchIds = await Match.find({ tournament: id }).distinct("_id");
  await MatchEvent.deleteMany({ match: { $in: matchIds } });
  await Match.deleteMany({ tournament: id });
  await Tournament.findByIdAndDelete(id);
}

/* ------------------------------------------------------------ Fixtures */

export async function generateFixtures(id, userId) {
  const tournament = await findTournament(id);
  if (tournament.format === "knockout") {
    throw httpError(400, "A knockout tournament has no league fixtures. Generate the knockout bracket instead.");
  }
  if (await Match.exists({ tournament: id, stage: "league" })) {
    throw httpError(409, "League fixtures have already been generated");
  }

  const fixtures = generateRoundRobin(tournament.teams, tournament.legs).map((f) => ({
    ...f, stage: "league", date: scheduleDate(tournament, f.round - 1),
  }));
  await Match.insertMany(buildMatchDocs(tournament, fixtures, userId));
  return matchesOf(id);
}

export async function generateKnockouts(id, userId) {
  const tournament = await findTournament(id);
  if (tournament.format === "round_robin") {
    throw httpError(400, "This tournament has no knockout stage");
  }
  if (await Match.exists({ tournament: id, stage: { $in: KNOCKOUT_ORDER } })) {
    throw httpError(409, "The knockout bracket has already been generated");
  }

  let seeds;
  let lastLeagueRound = 0;
  if (tournament.format === "knockout") {
    seeds = tournament.teams;
  } else {
    const league = await Match.find({ tournament: id, stage: "league" });
    if (!league.length) throw httpError(409, "Generate league fixtures first");
    if (league.some((m) => m.status !== "Completed" || !m.result?.kind)) {
      throw httpError(409, "All league matches need a recorded result before the knockout can be seeded");
    }
    const table = computePointsTable(tournament.teams, league, tournament.pointsRules);
    seeds = table.slice(0, tournament.qualifiers).map((row) => row.team);
    lastLeagueRound = Math.max(...league.map((m) => m.round || 0));
  }

  const slots = generateKnockoutSlots(seeds);
  const stages = KNOCKOUT_STAGES[seeds.length];
  const fixtures = slots.map((slot) => ({
    ...slot,
    round: lastLeagueRound + stages.indexOf(slot.stage) + 1,
    date: scheduleDate(tournament, lastLeagueRound + stages.indexOf(slot.stage)),
  }));
  await Match.insertMany(buildMatchDocs(tournament, fixtures, userId));
  return matchesOf(id);
}

/* -------------------------------------------------------------- Results */

const knockoutSize = (matches) => {
  const first = KNOCKOUT_ORDER.find((stage) => matches.some((m) => m.stage === stage));
  return first ? { quarterfinal: 8, semifinal: 4, final: 2 }[first] : 0;
};

async function refreshTournamentState(tournament) {
  const matches = await Match.find({ tournament: tournament._id }).select("stage status result");
  if (!matches.length) return;

  const hasFinal = matches.some((m) => m.stage === "final");
  const final = matches.find((m) => m.stage === "final");
  const allDone = matches.every((m) => m.status === "Completed" && m.result?.kind);
  const anyActive = matches.some((m) => m.status === "Live" || (m.status === "Completed" && m.result?.kind));

  const complete = tournament.format === "round_robin" ? allDone : Boolean(hasFinal && final.result?.kind && allDone);
  tournament.status = complete ? "completed" : anyActive ? "ongoing" : "upcoming";
  tournament.champion = complete && final?.result?.winner ? final.result.winner : undefined;
  await tournament.save();
}

const id = (value) => String(value?._id ?? value);

const sameResult = (a, b) =>
  Boolean(a?.kind) && a.kind === b.kind && String(a.winner ?? "") === String(b.winner ?? "") &&
  ["home", "away"].every((side) => ["runs", "wickets", "balls"].every((k) => (a[side]?.[k] ?? 0) === (b[side]?.[k] ?? 0)));

const knockoutSiblings = (tournamentId) =>
  Match.find({ tournament: tournamentId, stage: { $in: KNOCKOUT_ORDER } });

const nextSlotFor = (match, siblings) => {
  if (match.stage === "league") return { next: null, nextMatch: null };
  const next = nextKnockoutSlot(match.stage, match.bracketPosition, knockoutSize(siblings));
  const nextMatch = next ? siblings.find((m) => m.stage === next.stage && m.bracketPosition === next.position) : null;
  return { next, nextMatch };
};

const nextRoundLocked = async (nextMatch) =>
  Boolean(nextMatch) && (nextMatch.status === "Live" || nextMatch.result?.kind || await MatchEvent.exists({ match: nextMatch._id }));

/**
 * Core write: store a normalised result on the match and advance the bracket.
 * Idempotent. The points table is derived from stored results, never
 * incremented, so applying the same result twice cannot double count.
 */
async function applyResult(tournament, match, result, userId) {
  const homeId = id(match.teams?.home);
  const awayId = id(match.teams?.away);
  if (result.winner && ![homeId, awayId].includes(id(result.winner))) throw httpError(400, "Winner must be one of the two teams");

  if (match.stage === "league" && await Match.exists({ tournament: tournament._id, stage: { $in: KNOCKOUT_ORDER } })) {
    if (sameResult(match.result, result)) return match; // identical re-apply is a harmless no-op
    throw httpError(409, "The knockout bracket is already seeded from the league table, so league results are locked");
  }

  const { next, nextMatch } = nextSlotFor(match, match.stage === "league" ? [] : await knockoutSiblings(tournament._id));
  if (nextMatch) {
    const previous = match.result?.winner && id(match.result.winner);
    if (previous && previous !== id(result.winner) && await nextRoundLocked(nextMatch)) {
      throw httpError(409, "The next round has already started, so this winner can no longer be changed");
    }
  }

  match.result = { ...result, recordedBy: userId, recordedAt: new Date() };
  match.status = "Completed";
  match.winner = result.winner;
  await match.save();

  if (nextMatch) {
    nextMatch.teams[next.side] = result.winner;
    if (nextMatch.teams.home && nextMatch.teams.away && nextMatch.status === "Draft") nextMatch.status = "Ready";
    await nextMatch.save();
  }

  await refreshTournamentState(tournament);
  return match;
}

/** Throws a 409 if this match's recorded result is already built upon and cannot be withdrawn. */
export async function assertCanReopen(match) {
  if (!match?.tournament || !match.result?.kind) return;
  if (match.stage === "league") {
    if (await Match.exists({ tournament: match.tournament, stage: { $in: KNOCKOUT_ORDER } })) {
      throw httpError(409, "The knockout bracket is already seeded from the league table, so this result is locked");
    }
    return;
  }
  const { nextMatch } = nextSlotFor(match, await knockoutSiblings(match.tournament));
  if (await nextRoundLocked(nextMatch)) {
    throw httpError(409, "The next round has already started, so this result is locked");
  }
}

/** Withdraw a stored result (an undo reopened a scored match) and free the bracket slot it filled. */
async function reopenResult(matchId) {
  const match = await Match.findById(matchId);
  if (!match?.tournament || !match.result?.kind) return;
  await assertCanReopen(match);

  const { next, nextMatch } = nextSlotFor(match, await knockoutSiblings(match.tournament));
  if (nextMatch && next) {
    nextMatch.teams[next.side] = undefined;
    nextMatch.status = "Draft";
    await nextMatch.save();
  }
  await Match.updateOne({ _id: matchId }, { $unset: { result: 1, winner: 1 } });

  const tournament = await Tournament.findById(match.tournament);
  if (tournament) await refreshTournamentState(tournament);
}

/**
 * Called after every scoring event for a tournament match. Derives the match
 * result from the event log: records it when the match is finished, withdraws
 * it when an undo reopened the match, and refreshes the tournament status.
 * Knockout ties and abandoned knockouts need a person (tie-break, reschedule)
 * and are deliberately left unrecorded.
 */
export async function syncFromScoring(matchId, userId) {
  const match = await Match.findById(matchId);
  if (!match?.tournament) return;
  const tournament = await Tournament.findById(match.tournament);
  if (!tournament) return;

  const { config, state } = await loadScoredState(matchId);
  if (state?.status === "completed") {
    const result = resultFromScoring(state, config);
    const knockout = match.stage !== "league";
    const needsPerson = knockout && (result.kind === "tie" || result.kind === "no_result");
    if (!needsPerson) {
      await applyResult(tournament, match, result, userId);
      return;
    }
  } else if (match.result?.kind) {
    await reopenResult(matchId);
    return;
  }
  await refreshTournamentState(tournament);
}

// A scored match takes its result from the scoring log. The only thing a
// person may add is the tie-break winner of a tied knockout match.
async function resultForScoredMatch(match, input) {
  const { config, state } = await loadScoredState(match._id);
  if (state?.status !== "completed") throw httpError(409, "Finish scoring this match first; its result comes from the scorer");
  const result = resultFromScoring(state, config);
  if (result.kind !== "tie" || match.stage === "league") return result;

  const winner = id(input?.winner);
  if (![id(match.teams.home), id(match.teams.away)].includes(winner)) throw httpError(400, "Choose the tie-break winner");
  return { ...result, winner, tieBreak: String(input.tieBreak || "Super over").slice(0, 100) };
}

export async function recordResult(tournamentId, matchId, input, userId) {
  const tournament = await findTournament(tournamentId);
  const match = await Match.findOne({ _id: matchId, tournament: tournamentId });
  if (!match) throw httpError(404, "Match not found in this tournament");

  const scored = await MatchEvent.exists({ match: matchId });
  const result = scored ? await resultForScoredMatch(match, input) : validateResult(input, match);
  await applyResult(tournament, match, { ...result, note: result.note || input?.note || "" }, userId);
  return Match.findById(match._id).populate("teams.home teams.away result.winner", TEAM_FIELDS);
}

/* --------------------------------------------------------------- Detail */

export async function getPointsTable(id) {
  const tournament = await Tournament.findById(id).populate("teams", TEAM_FIELDS);
  if (!tournament) throw httpError(404, "Tournament not found");
  const league = await Match.find({ tournament: id, stage: "league" });
  const rows = computePointsTable(tournament.teams.map((t) => t._id), league, tournament.pointsRules);
  const byId = new Map(tournament.teams.map((t) => [String(t._id), t]));
  return rows.map((row) => ({ ...row, team: byId.get(String(row.team)) }));
}

export async function getTournamentDetail(id) {
  const tournament = await Tournament.findById(id).populate("teams champion", TEAM_FIELDS);
  if (!tournament) throw httpError(404, "Tournament not found");
  const [matches, pointsTable] = await Promise.all([matchesOf(id), getPointsTable(id)]);

  const scoredIds = new Set((await MatchEvent.distinct("match", { match: { $in: matches.map((m) => m._id) } })).map(String));
  const plain = matches.map((m) => ({ ...m.toObject(), scored: scoredIds.has(String(m._id)) }));
  return {
    tournament,
    pointsTable,
    fixtures: plain.filter((m) => m.stage === "league"),
    knockouts: plain.filter((m) => m.stage !== "league"),
    qualifierCount: tournament.format === "knockout" ? tournament.teams.length : tournament.qualifiers,
  };
}
