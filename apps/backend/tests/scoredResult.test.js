import test from "node:test";
import assert from "node:assert/strict";
import { replay } from "../utils/cricketEngine.js";
import { resultFromScoring } from "../utils/scoredResult.js";

const config = (n = 3) => ({
  overs: 1,
  battingFirst: "home",
  teams: {
    home: { id: "TEAM_H", players: Array.from({ length: n }, (_, i) => `h${i + 1}`) },
    away: { id: "TEAM_A", players: Array.from({ length: n }, (_, i) => `a${i + 1}`) },
  },
});
const first = (...balls) => [
  { type: "innings_start", striker: "h1", nonStriker: "h2", bowler: "a1" }, ...balls,
];
const second = { type: "innings_start", striker: "a1", nonStriker: "a2", bowler: "h1" };
const run = (r) => ({ type: "ball", runs: r });
const dots = (n) => Array.from({ length: n }, () => run(0));

test("unfinished match has no result", () => {
  assert.equal(resultFromScoring(replay(config(), first(run(1))), config()), null);
});

test("chasing side wins: scores, balls used, team id of the winner", () => {
  const cfg = config();
  const s = replay(cfg, [...first(run(6), ...dots(5)), second, run(6), run(6)]);
  assert.deepEqual(resultFromScoring(s, cfg), {
    kind: "win", winner: "TEAM_A", note: "Scored live",
    home: { runs: 6, wickets: 0, balls: 6, allOut: false },
    away: { runs: 12, wickets: 0, balls: 2, allOut: false },
  });
});

test("first innings side wins by runs; all-out flag comes from the engine, not from 10 wickets", () => {
  const cfg = config(2); // XI of 2: one wicket is all out
  const bowled = { type: "ball", wicket: { kind: "bowled" } };
  const s = replay(cfg, [...first(run(4), run(1), run(1), run(0), run(0), run(0)), second, bowled]);
  const r = resultFromScoring(s, cfg);
  assert.equal(r.kind, "win");
  assert.equal(r.winner, "TEAM_H");
  assert.equal(r.away.allOut, true);
  assert.equal(r.away.wickets, 1);
  assert.equal(r.home.allOut, false);
});

test("level scores give a tie with no winner (the caller decides what a tie means)", () => {
  const cfg = config();
  const s = replay(cfg, [...first(run(6), ...dots(5)), second, run(6), ...dots(5)]);
  const r = resultFromScoring(s, cfg);
  assert.equal(r.kind, "tie");
  assert.equal(r.winner, undefined);
  assert.equal(r.home.runs, r.away.runs);
});

test("abandoned match is a no result", () => {
  const cfg = config();
  const s = replay(cfg, [...first(run(2)), { type: "abandon", note: "Rain" }]);
  assert.deepEqual(resultFromScoring(s, cfg), { kind: "no_result", note: "Rain" });
});
