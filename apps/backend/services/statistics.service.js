import Player from "../models/Player.js";
import Team from "../models/Team.js";
import { httpError, loadFinishedMatches } from "./finishedMatches.js";
import { aggregatePlayer, leaderboards, matchContributions } from "../utils/playerStats.js";

/**
 * Replay every completed, scored match and collect each player's per-match
 * contribution. Nothing is persisted: stats are always a function of the logs.
 */
async function collect(filter = {}) {
  const finished = await loadFinishedMatches(filter);
  const byPlayer = new Map();
  for (const { match, config, state } of finished) {
    for (const c of matchContributions(state, config)) {
      const side = config.teams.home.players.includes(c.player) ? "home" : "away";
      const meta = {
        matchId: String(match._id), date: match.details?.matchDate, stage: match.stage || null,
        tournament: match.tournament ? String(match.tournament) : null,
        ownTeam: config.teams[side].id, opponent: config.teams[side === "home" ? "away" : "home"].id,
      };
      if (!byPlayer.has(c.player)) byPlayer.set(c.player, []);
      byPlayer.get(c.player).push({ ...c, meta });
    }
  }
  return { byPlayer, matchesCounted: finished.length };
}

const nameOf = (p) => p?.fullName || p?.name || "Player";

export async function getPlayerStats(filter = {}) {
  const { byPlayer, matchesCounted } = await collect(filter);
  const players = await Player.find({ _id: { $in: [...byPlayer.keys()] } }).select("fullName name role jerseyNumber");
  const info = Object.fromEntries(players.map((p) => [String(p._id), p]));

  const rows = [...byPlayer.entries()]
    .filter(([pid]) => info[pid])
    .map(([pid, list]) => ({
      player: pid, name: nameOf(info[pid]), role: info[pid].role || "", jersey: info[pid].jerseyNumber ?? null,
      ...aggregatePlayer(list),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return { matchesCounted, players: rows, leaderboards: leaderboards(rows) };
}

export async function getPlayerProfile(playerId, filter = {}) {
  const player = await Player.findById(playerId).select("fullName name role jerseyNumber");
  if (!player) throw httpError(404, "Player not found");
  const { byPlayer } = await collect(filter);
  const list = byPlayer.get(String(playerId)) || [];

  const teams = await Team.find({ _id: { $in: list.flatMap((c) => [c.meta.ownTeam, c.meta.opponent]) } }).select("name shortName");
  const teamName = Object.fromEntries(teams.map((t) => [String(t._id), t.name]));

  const log = list
    .map((c) => ({
      matchId: c.meta.matchId, date: c.meta.date, stage: c.meta.stage,
      team: teamName[c.meta.ownTeam] || "", opponent: teamName[c.meta.opponent] || "",
      batting: c.batting, bowling: c.bowling, fielding: c.fielding,
    }))
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  return {
    player: { id: String(player._id), name: nameOf(player), role: player.role || "", jersey: player.jerseyNumber ?? null },
    stats: aggregatePlayer(list),
    matches: log,
  };
}
