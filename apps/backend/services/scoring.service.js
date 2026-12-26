import mongoose from "mongoose";
import Match from "../models/Match.js";
import MatchEvent from "../models/MatchEvent.js";
import Team from "../models/Team.js";
import Player from "../models/Player.js";
import { replay, summarize } from "../utils/cricketEngine.js";
import { buildConfig, toEngineEvent } from "./matchState.js";
import { assertCanReopen, syncFromScoring } from "./tournament.service.js";

const httpError = (statusCode, message, extra = {}) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  Object.assign(error, extra);
  return error;
};

const id = (value) => String(value?._id ?? value);

/* Only whitelisted fields reach the log, whatever the client sends. */
const SANITIZERS = {
  innings_start: (p) => ({ striker: id(p.striker), nonStriker: id(p.nonStriker), bowler: id(p.bowler) }),
  ball: (p) => ({
    runs: p.runs ?? 0,
    extra: p.extra || null,
    extraRuns: p.extraRuns ?? 0,
    wicket: p.wicket
      ? {
        kind: p.wicket.kind,
        playerOut: p.wicket.playerOut ? id(p.wicket.playerOut) : undefined,
        fielder: p.wicket.fielder ? id(p.wicket.fielder) : undefined,
        crossed: Boolean(p.wicket.crossed),
      }
      : null,
  }),
  new_batter: (p) => ({ batter: id(p.batter) }),
  bowler_change: (p) => ({ bowler: id(p.bowler) }),
  end_innings: (p) => ({ reason: p.reason === "time" ? "time" : "declared" }),
  abandon: (p) => ({ note: String(p.note || "").slice(0, 200) }),
  undo: () => ({}),
};

const findMatch = async (matchId) => {
  const match = await Match.findById(matchId).populate("teams.home teams.away", "name shortName players");
  if (!match) throw httpError(404, "Match not found");
  return match;
};

async function playerDirectory(ids) {
  const players = await Player.find({ _id: { $in: ids } }).select("fullName name jerseyNumber role");
  return Object.fromEntries(players.map((p) => [String(p._id), {
    id: String(p._id), name: p.fullName || p.name || "Player", jersey: p.jerseyNumber ?? null, role: p.role || "",
  }]));
}

async function squadsOf(match) {
  const squad = async (team) => {
    const full = await Team.findById(id(team)).select("players");
    return Object.values(await playerDirectory(full?.players || []));
  };
  return { home: await squad(match.teams.home), away: await squad(match.teams.away) };
}

/* ------------------------------------------------------------------ reads */

export async function getScoringView(matchId) {
  const match = await findMatch(matchId);
  const config = buildConfig(match);
  const rows = await MatchEvent.find({ match: matchId }).sort({ seq: 1 });

  const events = rows.map((row) => ({ seq: row.seq, clientId: row.clientId, ...toEngineEvent(row) }));
  const summary = config && events.length ? summarize(replay(config, events)) : null;
  const ids = config ? [...config.teams.home.players, ...config.teams.away.players] : [];

  return {
    match: {
      _id: match._id,
      status: match.status,
      matchType: match.matchType,
      overs: match.details?.overs || 20,
      ground: match.details?.ground || match.details?.venue || "",
      matchDate: match.details?.matchDate,
      tournament: match.tournament || null,
      stage: match.stage || null,
      teams: {
        home: { _id: id(match.teams.home), name: match.teams.home?.name, shortName: match.teams.home?.shortName },
        away: { _id: id(match.teams.away), name: match.teams.away?.name, shortName: match.teams.away?.shortName },
      },
      toss: match.toss?.winner ? { winner: id(match.toss.winner), decision: match.toss.decision } : null,
    },
    config,
    events,
    lastSeq: events.length ? events[events.length - 1].seq : 0,
    players: ids.length ? await playerDirectory(ids) : {},
    squads: config ? null : await squadsOf(match),
    summary,
  };
}

/* ------------------------------------------------------------------ setup */

export async function saveSetup(matchId, input) {
  const match = await findMatch(matchId);
  if (!["Draft", "Ready"].includes(match.status)) throw httpError(409, "Setup can only be changed before scoring starts");
  if (await MatchEvent.exists({ match: matchId })) throw httpError(409, "Scoring has already started for this match");
  if (!match.teams?.home || !match.teams?.away) throw httpError(400, "The match needs two teams");

  const decision = input.decision;
  if (!["bat", "bowl"].includes(decision)) throw httpError(400, "Toss decision must be bat or bowl");
  const tossWinner = id(input.tossWinner);
  if (![id(match.teams.home), id(match.teams.away)].includes(tossWinner)) throw httpError(400, "Toss winner must be one of the two teams");

  const xi = {};
  for (const side of ["home", "away"]) {
    const list = [...new Set((input[`${side}XI`] || []).map(id))];
    if (list.some((p) => !mongoose.isValidObjectId(p))) throw httpError(400, "Invalid player in the playing XI");
    if (list.length < 2 || list.length > 15) throw httpError(400, `Pick between 2 and 15 players for the ${side} side`);
    const team = await Team.findById(id(match.teams[side])).select("players");
    const squad = (team?.players || []).map(id);
    if (squad.length && list.some((p) => !squad.includes(p))) throw httpError(400, `Every ${side} player must belong to that team`);
    if ((await Player.countDocuments({ _id: { $in: list } })) !== list.length) throw httpError(400, "One or more selected players do not exist");
    xi[side] = list;
  }
  const shared = xi.home.filter((p) => xi.away.includes(p));
  if (shared.length) throw httpError(400, "A player cannot be in both playing XIs");

  match.toss = { winner: tossWinner, decision };
  match.playingXI = xi;
  match.status = "Ready";
  await match.save();
  return getScoringView(matchId);
}

/* ----------------------------------------------------------------- events */

/**
 * Append one event. Safe to retry: the same clientId returns the stored event.
 * A seq that is not exactly lastSeq + 1 is refused so the client can resync;
 * the log can never have gaps or reordering.
 */
export async function appendEvent(matchId, input, userId, { withView = true } = {}) {
  const sanitize = SANITIZERS[input?.type];
  if (!sanitize) throw httpError(400, "Unknown event type");
  const clientId = String(input.clientId || "").trim();
  if (!clientId) throw httpError(400, "clientId is required");

  const match = await findMatch(matchId);
  const config = buildConfig(match);
  if (!config) throw httpError(409, "Complete the toss and playing XI before scoring");

  const duplicate = await MatchEvent.findOne({ match: matchId, clientId });
  if (duplicate) return { duplicate: true, seq: duplicate.seq, ...(withView ? await getScoringView(matchId) : {}) };

  // A finished match accepts only an undo, to correct the final ball.
  const finished = ["Completed", "Abandoned"].includes(match.status);
  if (!["Ready", "Live"].includes(match.status) && !(finished && input.type === "undo")) {
    throw httpError(409, `A ${match.status.toLowerCase()} match cannot be scored`);
  }

  const rows = await MatchEvent.find({ match: matchId }).sort({ seq: 1 });
  const lastSeq = rows.length ? rows[rows.length - 1].seq : 0;
  const seq = input.seq === undefined ? lastSeq + 1 : Number(input.seq);
  if (seq !== lastSeq + 1) throw httpError(409, "Your scorer is out of date; reload to resync", { expectedSeq: lastSeq + 1 });

  const payload = sanitize(input);
  // The engine is the single judge of validity (throws a 400 ScoringError).
  const prior = rows.map(toEngineEvent);
  const before = prior.length ? replay(config, prior) : null;
  const state = replay(config, [...prior, { type: input.type, ...payload }]);

  // Undoing the last ball of a finished match reopens its tournament result.
  // Refuse up front if that result is already locked in by later rounds.
  if (before?.status === "completed" && state.status !== "completed") await assertCanReopen(match);

  try {
    await MatchEvent.create({ match: matchId, seq, clientId, type: input.type, payload, createdBy: userId });
  } catch (error) {
    if (error.code === 11000) throw httpError(409, "Another scorer saved an event first; reload to resync", { expectedSeq: lastSeq + 1 });
    throw error;
  }

  if (state.status === "completed") {
    match.status = state.result?.kind === "no_result" ? "Abandoned" : "Completed";
    const winnerSide = state.result?.winner;
    match.winner = winnerSide ? config.teams[winnerSide].id : undefined;
  } else {
    match.status = "Live";
    match.winner = undefined;
  }
  await match.save();

  // Idempotent: derives the tournament result (or clears it) from the log.
  await syncFromScoring(matchId, userId);

  return { duplicate: false, seq, ...(withView ? await getScoringView(matchId) : {}) };
}

/**
 * Apply an ordered batch of offline events. Each is judged exactly as a single
 * append (idempotent by clientId, strict seq, engine validation). Processing
 * stops at the first rejection: later events depend on earlier ones, so they
 * are reported as "skipped" and stay queued on the client. Nothing is dropped.
 */
export async function appendBatch(matchId, events, userId) {
  if (!Array.isArray(events) || !events.length) throw httpError(400, "events must be a non-empty array");
  if (events.length > 200) throw httpError(400, "At most 200 events per batch");
  const results = [];
  let stopped = false;
  for (const input of events) {
    const clientId = String(input?.clientId || "");
    if (stopped) { results.push({ clientId, status: "skipped" }); continue; }
    try {
      const r = await appendEvent(matchId, input, userId, { withView: false });
      results.push({ clientId, status: r.duplicate ? "duplicate" : "applied", seq: r.seq });
    } catch (error) {
      if (!error.statusCode || error.statusCode >= 500) throw error;
      stopped = true;
      results.push({
        clientId, status: "rejected", code: error.statusCode, message: error.message,
        ...(error.expectedSeq ? { expectedSeq: error.expectedSeq } : {}),
      });
    }
  }
  return { results, ...(await getScoringView(matchId)) };
}
