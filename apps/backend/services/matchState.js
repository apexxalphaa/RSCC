import Match from "../models/Match.js";
import MatchEvent from "../models/MatchEvent.js";
import { replay } from "../utils/cricketEngine.js";

const id = (value) => String(value?._id ?? value);

/** Engine config from the saved match setup, or null while setup is incomplete. */
export function buildConfig(match) {
  const home = match.teams?.home;
  const away = match.teams?.away;
  const winner = match.toss?.winner && id(match.toss.winner);
  const decision = match.toss?.decision;
  const homeXI = (match.playingXI?.home || []).map(id);
  const awayXI = (match.playingXI?.away || []).map(id);
  if (!home || !away || !winner || !decision || homeXI.length < 2 || awayXI.length < 2) return null;

  const tossSide = winner === id(home) ? "home" : "away";
  const battingFirst = decision === "bat" ? tossSide : tossSide === "home" ? "away" : "home";
  return {
    overs: match.details?.overs || 20,
    battingFirst,
    teams: { home: { id: id(home), players: homeXI }, away: { id: id(away), players: awayXI } },
  };
}

export const toEngineEvent = (row) => ({ type: row.type, ...row.payload });

/** Derived state of a scored match: { config, state, eventCount }. state is null if never scored. */
export async function loadScoredState(matchId) {
  const match = await Match.findById(matchId);
  const config = match ? buildConfig(match) : null;
  const rows = await MatchEvent.find({ match: matchId }).sort({ seq: 1 });
  if (!config || !rows.length) return { config, state: null, eventCount: rows.length };
  return { config, state: replay(config, rows.map(toEngineEvent)), eventCount: rows.length };
}
