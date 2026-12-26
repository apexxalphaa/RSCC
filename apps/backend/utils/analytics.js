/**
 * Analytics derived from replayed scoring state and attendance records.
 * Pure functions; nothing here is stored or incremented.
 */
const round2 = (n) => Math.round(n * 100) / 100;
const pct = (part, whole) => (whole > 0 ? round2((part / whole) * 100) : null);
const rate = (runs, balls) => (balls > 0 ? round2(runs / (balls / 6)) : null);

/** Which third of the innings an over (1-based) falls in. */
export function phaseOf(overNumber, totalOvers) {
  const third = totalOvers / 3;
  if (overNumber <= Math.ceil(third)) return "early";
  if (overNumber > totalOvers - Math.ceil(third)) return "late";
  return "middle";
}

/** Match analytics: per innings progression, phases, scoring mix and partnerships. */
export function matchAnalytics(state, config) {
  return state.innings.map((inn) => {
    let cumulative = 0;
    let wicketsSoFar = 0;
    const overs = inn.overs
      .filter((o) => o.balls.length > 0)
      .map((o) => {
        cumulative += o.runs;
        wicketsSoFar += o.wickets;
        return {
          over: o.number, runs: o.runs, wickets: o.wickets, legalBalls: o.legalBalls,
          cumulativeRuns: cumulative, cumulativeWickets: wicketsSoFar,
        };
      });

    const phases = { early: { runs: 0, wickets: 0, balls: 0 }, middle: { runs: 0, wickets: 0, balls: 0 }, late: { runs: 0, wickets: 0, balls: 0 } };
    let legal = 0; let dots = 0; let fours = 0; let sixes = 0;
    for (const o of inn.overs) {
      const p = phases[phaseOf(o.number, config.overs)];
      p.runs += o.runs; p.wickets += o.wickets; p.balls += o.legalBalls;
      for (const b of o.balls) {
        if (b.legal) { legal += 1; if (b.runs === 0) dots += 1; }
        if (b.boundary === 4) fours += 1;
        if (b.boundary === 6) sixes += 1;
      }
    }
    const boundaryRuns = fours * 4 + sixes * 6;
    const extrasTotal = Object.values(inn.extras).reduce((a, b) => a + b, 0);

    return {
      no: inn.no, battingSide: inn.battingSide, bowlingSide: inn.bowlingSide,
      runs: inn.runs, wickets: inn.wickets, legalBalls: inn.legalBalls, runRate: rate(inn.runs, inn.legalBalls),
      endReason: inn.endReason, target: inn.target,
      overs,
      phases: Object.fromEntries(Object.entries(phases).map(([k, v]) => [k, { ...v, runRate: rate(v.runs, v.balls) }])),
      scoring: {
        dotBallPct: pct(dots, legal), fours, sixes, boundaryRuns,
        boundaryPct: pct(boundaryRuns, inn.runs),
        extras: { ...inn.extras, total: extrasTotal }, extrasPct: pct(extrasTotal, inn.runs),
      },
      partnerships: inn.partnerships.map((p) => ({ batters: p.batters, runs: p.runs, balls: p.balls })),
      fallOfWickets: inn.fow,
    };
  });
}

/**
 * Team analytics from finished matches.
 * results: [{ teamId, opponentId, date, side, state }] one per team per match.
 * Returns the record, scoring averages, recent form and head-to-head.
 */
export function teamRecord(entries) {
  const sorted = [...entries].sort((a, b) => new Date(a.date) - new Date(b.date));
  const rec = { played: 0, won: 0, lost: 0, tied: 0, noResult: 0 };
  const scores = { first: [], chase: [] };
  const totals = [];
  const h2h = new Map();
  const form = [];
  let runsFor = 0; let ballsFor = 0; let runsAgainst = 0; let ballsAgainst = 0;

  for (const e of sorted) {
    const { state, side } = e;
    const r = state.result;
    if (!r || r.kind === "no_result") { rec.noResult += 1; continue; }
    rec.played += 1;
    const outcome = r.kind === "tie" ? "T" : r.winner === side ? "W" : "L";
    if (outcome === "W") rec.won += 1; else if (outcome === "L") rec.lost += 1; else rec.tied += 1;
    form.push(outcome);

    const mine = state.innings.find((i) => i.battingSide === side);
    const theirs = state.innings.find((i) => i.battingSide !== side);
    if (mine) {
      totals.push({ runs: mine.runs, wickets: mine.wickets, allOut: mine.endReason === "all_out" });
      (mine.no === 1 ? scores.first : scores.chase).push(mine.runs);
      runsFor += mine.runs; ballsFor += mine.legalBalls;
    }
    if (theirs) { runsAgainst += theirs.runs; ballsAgainst += theirs.legalBalls; }

    const h = h2h.get(e.opponentId) || { opponent: e.opponentId, played: 0, won: 0, lost: 0, tied: 0 };
    h.played += 1;
    if (outcome === "W") h.won += 1; else if (outcome === "L") h.lost += 1; else h.tied += 1;
    h2h.set(e.opponentId, h);
  }

  const avg = (list) => (list.length ? round2(list.reduce((a, b) => a + b, 0) / list.length) : null);
  return {
    ...rec,
    winPct: pct(rec.won, rec.played),
    battingFirstAvg: avg(scores.first), chasingAvg: avg(scores.chase),
    highest: totals.length ? Math.max(...totals.map((t) => t.runs)) : null,
    lowest: totals.length ? Math.min(...totals.map((t) => t.runs)) : null,
    runRateFor: rate(runsFor, ballsFor), runRateAgainst: rate(runsAgainst, ballsAgainst),
    form: form.slice(-5),
    headToHead: [...h2h.values()],
  };
}

/**
 * Attendance analytics. sessions: [{ date: "YYYY-MM-DD", entries: [{ player, status }] }].
 * Attendance rate counts Present and Late as attended. A player is only measured
 * against sessions in which they have an entry.
 */
export const ATTENDANCE_ALERT_BELOW = 75;

export function attendanceAnalytics(sessions, { alertBelow = ATTENDANCE_ALERT_BELOW } = {}) {
  const perPlayer = new Map();
  const perMonth = new Map();
  const tally = (map, key) => map.get(key) || map.set(key, { present: 0, late: 0, absent: 0 }).get(key);
  const k = (s) => s.toLowerCase();

  for (const s of sessions) {
    const month = String(s.date).slice(0, 7);
    for (const e of s.entries) {
      if (!["Present", "Late", "Absent"].includes(e.status)) continue;
      tally(perPlayer, String(e.player))[k(e.status)] += 1;
      tally(perMonth, month)[k(e.status)] += 1;
    }
  }
  const withRate = (t) => {
    const total = t.present + t.late + t.absent;
    return { ...t, total, rate: pct(t.present + t.late, total) };
  };
  const players = [...perPlayer.entries()].map(([player, t]) => ({ player, ...withRate(t) }))
    .sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101));
  const months = [...perMonth.entries()].map(([month, t]) => ({ month, ...withRate(t) })).sort((a, b) => a.month.localeCompare(b.month));
  const overall = withRate([...perPlayer.values()].reduce((a, t) => ({ present: a.present + t.present, late: a.late + t.late, absent: a.absent + t.absent }), { present: 0, late: 0, absent: 0 }));
  return {
    sessions: sessions.length, overall, months, players,
    belowThreshold: players.filter((p) => p.rate !== null && p.rate < alertBelow).map((p) => p.player),
    threshold: alertBelow,
  };
}
