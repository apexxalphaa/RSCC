import mongoose from "mongoose";
import Match from "../models/Match.js";
import MatchEvent from "../models/MatchEvent.js";
import { replay } from "../utils/cricketEngine.js";
import { buildConfig, toEngineEvent } from "./matchState.js";

export const httpError = (statusCode, message) => Object.assign(new Error(message), { statusCode });

/**
 * Completed matches that were scored ball by ball, each replayed from its log.
 * Hand-entered results (no ball data), unfinished, abandoned and no-result
 * matches are excluded, so every derived figure is reproducible from the logs.
 * Returns [{ match, config, state }].
 */
export async function loadFinishedMatches({ tournament, matchIds } = {}) {
  if (tournament && !mongoose.isValidObjectId(tournament)) throw httpError(400, "Invalid tournament id");
  const query = { status: "Completed" };
  if (tournament) query.tournament = tournament;
  if (matchIds) query._id = { $in: matchIds };
  const matches = await Match.find(query).select("teams playingXI toss details tournament stage matchNumber status");
  if (!matches.length) return [];

  const rows = await MatchEvent.find({ match: { $in: matches.map((m) => m._id) } }).sort({ match: 1, seq: 1 });
  const logs = new Map();
  for (const row of rows) {
    const key = String(row.match);
    if (!logs.has(key)) logs.set(key, []);
    logs.get(key).push(row);
  }

  const finished = [];
  for (const match of matches) {
    const config = buildConfig(match);
    const log = logs.get(String(match._id));
    if (!config || !log?.length) continue;
    let state;
    try { state = replay(config, log.map(toEngineEvent)); } catch { continue; }
    if (state.status !== "completed" || state.result?.kind === "no_result") continue;
    finished.push({ match, config, state });
  }
  return finished;
}
