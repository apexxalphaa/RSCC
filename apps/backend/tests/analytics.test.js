import test from "node:test";
import assert from "node:assert/strict";
import { replay } from "../utils/cricketEngine.js";
import { matchAnalytics, phaseOf, teamRecord, attendanceAnalytics } from "../utils/analytics.js";

const ids = (p, n) => Array.from({ length: n }, (_, i) => `${p}${i + 1}`);
const config = { overs: 3, battingFirst: "home", teams: { home: { id: "T1", players: ids("h", 5) }, away: { id: "T2", players: ids("a", 5) } } };
const b = (runs, x = {}) => ({ type: "ball", runs, ...x });
const over = (...runs) => runs.map((r) => b(r));

const log = [
  { type: "innings_start", striker: "h1", nonStriker: "h2", bowler: "a1" },
  ...over(4, 0, 1, 6, 0, 0),                              // over 1: 11
  { type: "bowler_change", bowler: "a2" },
  b(0, { extra: "wide", extraRuns: 0 }), ...over(1, 1, 0, 0, 2), // over 2: wide(1) + 4 = 5 ... 6 legal needed
  b(0),
  { type: "bowler_change", bowler: "a3" },
  ...over(6, 6, 0, 1, 0, 1),                              // over 3: 14
];

test("phases split overs into thirds, early/middle/late", () => {
  assert.deepEqual([1, 2, 3].map((o) => phaseOf(o, 3)), ["early", "middle", "late"]);
  assert.deepEqual([1, 5, 6, 7, 10, 20].map((o) => phaseOf(o, 20)), ["early", "early", "early", "early", "middle", "late"]);
  assert.equal(phaseOf(8, 20), "middle");
  assert.equal(phaseOf(14, 20), "late");
});

test("match analytics conserve runs, wickets and balls across every breakdown", () => {
  const state = replay(config, log);
  const [inn] = matchAnalytics(state, config);
  const engine = state.innings[0];
  assert.equal(inn.runs, engine.runs);
  assert.equal(inn.overs.reduce((s, o) => s + o.runs, 0), inn.runs);
  assert.equal(inn.overs.at(-1).cumulativeRuns, inn.runs);
  const ph = Object.values(inn.phases);
  assert.equal(ph.reduce((s, p) => s + p.runs, 0), inn.runs);
  assert.equal(ph.reduce((s, p) => s + p.balls, 0), inn.legalBalls);
  assert.equal(inn.phases.early.runs, 11);
  assert.equal(inn.phases.late.runs, 14);
  assert.equal(inn.phases.late.runRate, 14);
  // scoring mix: 6,6,6 sixes = 3; one four
  assert.equal(inn.scoring.sixes, 3);
  assert.equal(inn.scoring.fours, 1);
  assert.equal(inn.scoring.boundaryRuns, 22);
  assert.equal(inn.scoring.extras.wide, 1);
  assert.equal(inn.scoring.extras.total, 1);
  // dot balls counted on legal deliveries only (wide excluded)
  const legalDots = state.innings[0].overs.flatMap((o) => o.balls).filter((x) => x.legal && x.runs === 0).length;
  assert.equal(inn.scoring.dotBallPct, Math.round((legalDots / inn.legalBalls) * 10000) / 100);
  assert.equal(inn.partnerships.reduce((s, p) => s + p.runs, 0), inn.runs);
});

const fakeState = (home, away, winner) => ({
  result: winner === "tie" ? { kind: "tie", winner: null } : winner === "none" ? { kind: "no_result" } : { kind: "win", winner },
  innings: [
    { no: 1, battingSide: "home", runs: home, legalBalls: 120, wickets: 5, endReason: "overs_complete" },
    { no: 2, battingSide: "away", runs: away, legalBalls: 120, wickets: 9, endReason: "all_out" },
  ],
});

test("team record: W/L/T, averages by batting position, form, head to head", () => {
  const e = (date, side, opp, state) => ({ teamId: "T1", opponentId: opp, date, side, state });
  const r = teamRecord([
    e("2026-01-01", "home", "T2", fakeState(150, 100, "home")),   // W, batted first 150
    e("2026-01-08", "away", "T3", fakeState(120, 130, "away")),   // W, chased 130
    e("2026-01-15", "home", "T2", fakeState(90, 95, "away")),     // L
    e("2026-01-22", "home", "T3", fakeState(100, 100, "tie")),    // T
    e("2026-01-29", "home", "T3", fakeState(0, 0, "none")),       // no result ignored in record
  ]);
  assert.deepEqual([r.played, r.won, r.lost, r.tied, r.noResult], [4, 2, 1, 1, 1]);
  assert.equal(r.winPct, 50);
  assert.deepEqual(r.form, ["W", "W", "L", "T"]);
  assert.equal(r.battingFirstAvg, round(((150 + 90 + 100) / 3)));
  assert.equal(r.chasingAvg, 130);
  assert.equal(r.highest, 150);
  assert.equal(r.lowest, 90);
  const t2 = r.headToHead.find((h) => h.opponent === "T2");
  assert.deepEqual([t2.played, t2.won, t2.lost], [2, 1, 1]);
  // run rates are runs per over over all legal balls
  assert.equal(r.runRateFor, round((150 + 130 + 90 + 100) / (480 / 6)));
});
const round = (n) => Math.round(n * 100) / 100;

test("attendance: late counts as attended, month trend, alerts below threshold, no data -> no rate", () => {
  const s = (date, ...e) => ({ date, entries: e.map(([player, status]) => ({ player, status })) });
  const a = attendanceAnalytics([
    s("2026-01-05", ["p1", "Present"], ["p2", "Absent"], ["p3", "Late"]),
    s("2026-01-12", ["p1", "Present"], ["p2", "Absent"]),
    s("2026-02-02", ["p1", "Absent"], ["p2", "Present"], ["p3", "Present"]),
    s("2026-02-09", ["p1", "Present"], ["p2", "Present"]),
  ]);
  const by = Object.fromEntries(a.players.map((p) => [p.player, p]));
  assert.equal(by.p1.rate, 75);
  assert.equal(by.p2.rate, 50);
  assert.equal(by.p3.rate, 100); // Late counts as attended
  assert.deepEqual(a.belowThreshold, ["p2"]); // p1 at exactly 75 is not below
  assert.deepEqual(a.months.map((m) => [m.month, m.total]), [["2026-01", 5], ["2026-02", 5]]);
  assert.equal(a.overall.total, 10);
  assert.equal(a.overall.rate, 70);
  assert.equal(a.players[0].player, "p2"); // worst first
  const empty = attendanceAnalytics([]);
  assert.equal(empty.overall.rate, null);
  assert.equal(empty.sessions, 0);
});
