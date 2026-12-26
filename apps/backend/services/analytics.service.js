import Attendance from "../models/Attendance.js";
import Player from "../models/Player.js";
import Team from "../models/Team.js";
import { attendanceAnalytics, matchAnalytics, teamRecord } from "../utils/analytics.js";
import { httpError, loadFinishedMatches } from "./finishedMatches.js";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

async function teamNames(ids) {
  const teams = await Team.find({ _id: { $in: [...ids] } }).select("name shortName");
  return Object.fromEntries(teams.map((t) => [String(t._id), { name: t.name, shortName: t.shortName || t.name }]));
}

export async function listAnalyzableMatches(filter = {}) {
  const finished = await loadFinishedMatches(filter);
  const names = await teamNames(finished.flatMap((f) => [f.config.teams.home.id, f.config.teams.away.id]));
  return finished
    .map(({ match, config, state }) => ({
      id: String(match._id), number: match.matchNumber, date: match.details?.matchDate, overs: config.overs,
      home: names[config.teams.home.id]?.name || "Home", away: names[config.teams.away.id]?.name || "Away",
      scores: state.innings.map((i) => `${i.runs}/${i.wickets}`),
    }))
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

export async function getMatchAnalytics(matchId) {
  const [found] = await loadFinishedMatches({ matchIds: [matchId] });
  if (!found) throw httpError(404, "Analytics are available for completed matches scored ball by ball");
  const { match, config, state } = found;
  const innings = matchAnalytics(state, config);

  const names = await teamNames([config.teams.home.id, config.teams.away.id]);
  const playerIds = new Set(innings.flatMap((i) => i.partnerships.flatMap((p) => p.batters)));
  const players = await Player.find({ _id: { $in: [...playerIds] } }).select("fullName name");
  const playerName = Object.fromEntries(players.map((p) => [String(p._id), p.fullName || p.name || "Player"]));

  return {
    match: {
      id: String(match._id), number: match.matchNumber, date: match.details?.matchDate, overs: config.overs,
      teams: { home: names[config.teams.home.id], away: names[config.teams.away.id] }, result: state.result,
    },
    innings: innings.map((i) => ({
      ...i,
      partnerships: i.partnerships.map((p) => ({ ...p, names: p.batters.map((b) => playerName[b] || "Player") })),
    })),
  };
}

export async function getTeamAnalytics(filter = {}) {
  const finished = await loadFinishedMatches(filter);
  const byTeam = new Map();
  for (const { match, config, state } of finished) {
    for (const side of ["home", "away"]) {
      const teamId = config.teams[side].id;
      const opponentId = config.teams[side === "home" ? "away" : "home"].id;
      if (!byTeam.has(teamId)) byTeam.set(teamId, []);
      byTeam.get(teamId).push({ teamId, opponentId, date: match.details?.matchDate, side, state });
    }
  }
  const names = await teamNames([...byTeam.keys()]);
  const teams = [...byTeam.entries()].map(([teamId, entries]) => {
    const rec = teamRecord(entries);
    return {
      team: teamId, name: names[teamId]?.name || "Team", ...rec,
      headToHead: rec.headToHead.map((h) => ({ ...h, opponentName: names[h.opponent]?.name || "Team" })),
    };
  }).sort((a, b) => (b.winPct ?? -1) - (a.winPct ?? -1) || a.name.localeCompare(b.name));
  return { matchesCounted: finished.length, teams };
}

export async function getAttendanceAnalytics({ from, to } = {}) {
  for (const d of [from, to]) if (d && !DATE.test(d)) throw httpError(400, "Dates must be YYYY-MM-DD");
  const query = {};
  if (from || to) query.sessionDate = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  const sessions = (await Attendance.find(query).select("sessionDate entries")).map((s) => ({
    date: s.sessionDate, entries: s.entries.map((e) => ({ player: String(e.player), status: e.status })),
  }));
  const result = attendanceAnalytics(sessions);
  const players = await Player.find({ _id: { $in: result.players.map((p) => p.player) } }).select("fullName name");
  const name = Object.fromEntries(players.map((p) => [String(p._id), p.fullName || p.name || "Player"]));
  return { ...result, players: result.players.map((p) => ({ ...p, name: name[p.player] || "Player" })) };
}
