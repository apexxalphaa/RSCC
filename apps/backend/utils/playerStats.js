/**
 * Player statistics, derived ONLY from replayed scoring state. Nothing is
 * stored or incremented: change the event log and the numbers change with it.
 * Pure functions, no database access.
 *
 * Scope: completed matches only (in-progress and abandoned matches are
 * excluded so figures never move under a reader mid-match).
 * Not tracked by the scoring engine, so not reported: wicket-keeping
 * dismissals as such, dropped catches, retired batters, substitute fielders.
 */
import { oversString } from "./cricketEngine.js";

const round2 = (n) => Math.round(n * 100) / 100;

/** One player's contribution to one finished match, from the replayed state. */
export function matchContributions(state, config) {
  const out = new Map();
  const get = (playerId) => {
    if (!out.has(playerId)) {
      out.set(playerId, {
        player: playerId,
        batting: null,
        bowling: null,
        fielding: { catches: 0, stumpings: 0, runOuts: 0 },
      });
    }
    return out.get(playerId);
  };

  // Everyone in a playing XI played the match, even if they never batted or bowled.
  for (const side of ["home", "away"]) for (const p of config.teams[side].players) get(String(p));

  for (const inn of state.innings) {
    for (const b of Object.values(inn.batters)) {
      get(b.id).batting = {
        runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes, out: b.out,
        dismissal: b.dismissal?.kind ?? null,
      };
      const d = b.dismissal;
      if (d?.fielder) {
        const f = get(d.fielder).fielding;
        if (d.kind === "caught") f.catches += 1;
        else if (d.kind === "stumped") f.stumpings += 1;
        else if (d.kind === "run_out") f.runOuts += 1;
      }
    }
    for (const w of Object.values(inn.bowlers)) {
      const c = get(w.id);
      const prev = c.bowling;
      c.bowling = {
        legalBalls: (prev?.legalBalls || 0) + w.legalBalls,
        runs: (prev?.runs || 0) + w.runs,
        wickets: (prev?.wickets || 0) + w.wickets,
        maidens: (prev?.maidens || 0) + w.maidens,
        wides: (prev?.wides || 0) + w.wides,
        noballs: (prev?.noballs || 0) + w.noballs,
        dots: (prev?.dots || 0) + w.dots,
      };
    }
  }
  return [...out.values()];
}

/** Career/season figures from a list of per-match contributions (one player). */
export function aggregatePlayer(contributions) {
  const bat = {
    innings: 0, notOuts: 0, runs: 0, balls: 0, fours: 0, sixes: 0,
    fifties: 0, hundreds: 0, ducks: 0, highest: null,
  };
  const bowl = {
    innings: 0, legalBalls: 0, runs: 0, wickets: 0, maidens: 0, wides: 0, noballs: 0, dots: 0,
    fourWickets: 0, fiveWickets: 0, best: null,
  };
  const field = { catches: 0, stumpings: 0, runOuts: 0 };

  for (const c of contributions) {
    if (c.batting) {
      const b = c.batting;
      bat.innings += 1;
      if (!b.out) bat.notOuts += 1;
      bat.runs += b.runs; bat.balls += b.balls; bat.fours += b.fours; bat.sixes += b.sixes;
      if (b.runs >= 100) bat.hundreds += 1; else if (b.runs >= 50) bat.fifties += 1;
      if (b.out && b.runs === 0) bat.ducks += 1;
      // Highest score: higher runs wins; at equal runs a not-out beats out.
      if (!bat.highest || b.runs > bat.highest.runs || (b.runs === bat.highest.runs && !b.out && bat.highest.out)) {
        bat.highest = { runs: b.runs, out: b.out };
      }
    }
    if (c.bowling && c.bowling.legalBalls > 0) {
      const w = c.bowling;
      bowl.innings += 1;
      for (const k of ["legalBalls", "runs", "wickets", "maidens", "wides", "noballs", "dots"]) bowl[k] += w[k];
      if (w.wickets >= 5) bowl.fiveWickets += 1; else if (w.wickets === 4) bowl.fourWickets += 1;
      if (!bowl.best || w.wickets > bowl.best.wickets || (w.wickets === bowl.best.wickets && w.runs < bowl.best.runs)) {
        bowl.best = { wickets: w.wickets, runs: w.runs };
      }
    }
    field.catches += c.fielding.catches; field.stumpings += c.fielding.stumpings; field.runOuts += c.fielding.runOuts;
  }

  const dismissals = bat.innings - bat.notOuts;
  return {
    matches: contributions.length,
    batting: {
      ...bat,
      average: dismissals > 0 ? round2(bat.runs / dismissals) : null,
      strikeRate: bat.balls > 0 ? round2((bat.runs / bat.balls) * 100) : null,
      highestText: bat.highest ? `${bat.highest.runs}${bat.highest.out ? "" : "*"}` : null,
    },
    bowling: {
      ...bowl,
      overs: oversString(bowl.legalBalls),
      average: bowl.wickets > 0 ? round2(bowl.runs / bowl.wickets) : null,
      economy: bowl.legalBalls > 0 ? round2(bowl.runs / (bowl.legalBalls / 6)) : null,
      strikeRate: bowl.wickets > 0 ? round2(bowl.legalBalls / bowl.wickets) : null,
      bestText: bowl.best ? `${bowl.best.wickets}/${bowl.best.runs}` : null,
    },
    fielding: { ...field, dismissals: field.catches + field.stumpings + field.runOuts },
  };
}

export const QUALIFY = { strikeRateMinBalls: 30, economyMinBalls: 18, averageMinInnings: 3 };

/**
 * stats: [{ player, name, ...aggregatePlayer }] -> leaderboards.
 * Rate leaderboards need a minimum sample so one lucky ball cannot top them.
 */
export function leaderboards(stats, limit = 5) {
  const top = (rows, key, dir = "desc") =>
    [...rows].sort((a, b) => (dir === "desc" ? key(b) - key(a) : key(a) - key(b)) || a.name.localeCompare(b.name)).slice(0, limit);
  const pick = (rows, value, extra = {}) => rows.map((r) => ({ player: r.player, name: r.name, value: value(r), ...extra }));

  const batters = stats.filter((s) => s.batting.runs > 0);
  const bowlers = stats.filter((s) => s.bowling.wickets > 0);
  const sr = stats.filter((s) => s.batting.balls >= QUALIFY.strikeRateMinBalls);
  const eco = stats.filter((s) => s.bowling.legalBalls >= QUALIFY.economyMinBalls);
  const fielders = stats.filter((s) => s.fielding.dismissals > 0);
  return {
    runs: pick(top(batters, (s) => s.batting.runs), (s) => s.batting.runs),
    wickets: pick(top(bowlers, (s) => s.bowling.wickets), (s) => s.bowling.wickets),
    strikeRate: pick(top(sr, (s) => s.batting.strikeRate), (s) => s.batting.strikeRate),
    economy: pick(top(eco, (s) => s.bowling.economy, "asc"), (s) => s.bowling.economy),
    sixes: pick(top(stats.filter((s) => s.batting.sixes > 0), (s) => s.batting.sixes), (s) => s.batting.sixes),
    fielding: pick(top(fielders, (s) => s.fielding.dismissals), (s) => s.fielding.dismissals),
    qualification: QUALIFY,
  };
}
