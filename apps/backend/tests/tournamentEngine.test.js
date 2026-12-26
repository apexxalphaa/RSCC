import test from "node:test";
import assert from "node:assert/strict";
import {
  generateRoundRobin, computePointsTable, generateKnockoutSlots,
  nextKnockoutSlot, validateResult, netRunRate,
} from "../utils/tournamentEngine.js";

const teams = (n) => Array.from({ length: n }, (_, i) => `T${i + 1}`);

test("round robin: 4 teams -> 6 fixtures, each pair once, each team once per round", () => {
  const f = generateRoundRobin(teams(4));
  assert.equal(f.length, 6);
  assert.equal(new Set(f.map((x) => [x.home, x.away].sort().join("-"))).size, 6);
  for (let r = 1; r <= 3; r += 1) {
    const inRound = f.filter((x) => x.round === r).flatMap((x) => [x.home, x.away]);
    assert.equal(new Set(inRound).size, 4);
  }
});

test("round robin: odd team count gives byes, 5 teams -> 10 fixtures over 5 rounds", () => {
  const f = generateRoundRobin(teams(5));
  assert.equal(f.length, 10);
  assert.equal(Math.max(...f.map((x) => x.round)), 5);
});

test("round robin: double leg mirrors home/away", () => {
  const f = generateRoundRobin(teams(4), 2);
  assert.equal(f.length, 12);
  const first = f.find((x) => x.round === 1);
  assert.ok(f.find((x) => x.round === 4 && x.home === first.away && x.away === first.home));
});

const completed = (home, away, result, overs = 20) => ({
  stage: "league", status: "Completed", teams: { home, away }, details: { overs }, result,
});

test("points table: win/tie/no result, NRR with all-out charged full overs", () => {
  const matches = [
    completed("A", "B", { kind: "win", winner: "A",
      home: { runs: 150, balls: 120, allOut: false }, away: { runs: 140, balls: 108, allOut: true } }),
    completed("A", "C", { kind: "tie", home: { runs: 100, balls: 120 }, away: { runs: 100, balls: 120 } }),
    completed("B", "C", { kind: "no_result" }),
  ];
  const t = computePointsTable(["A", "B", "C"], matches);
  const row = (x) => t.find((r) => r.team === x);
  assert.equal(row("A").points, 3);
  assert.equal(row("B").points, 1);
  assert.equal(row("C").points, 2);
  assert.equal(row("A").played, 2);
  assert.equal(t[0].team, "A");
  // A: (150+100)/40 - (140+100)/40 = 0.25 ; B: 140/20 - 150/20 = -0.5
  assert.equal(row("A").nrr, 0.25);
  assert.equal(row("B").nrr, -0.5);
});

test("points table ignores live and knockout matches and is repeatable", () => {
  const m = completed("A", "B", { kind: "win", winner: "B",
    home: { runs: 90, balls: 120 }, away: { runs: 91, balls: 100 } });
  const input = [m, { ...m, status: "Live" }, { ...m, stage: "final" }];
  const once = computePointsTable(["A", "B"], input);
  assert.deepEqual(once, computePointsTable(["A", "B"], input));
  assert.equal(once[0].team, "B");
  assert.equal(once[0].played, 1);
});

test("netRunRate is 0 with no balls", () => {
  assert.equal(netRunRate({ runsFor: 0, ballsFaced: 0, runsAgainst: 0, ballsBowled: 0 }), 0);
});

test("knockout bracket for 4 and 8 teams", () => {
  const four = generateKnockoutSlots(["s1", "s2", "s3", "s4"]);
  assert.deepEqual(four.filter((s) => s.stage === "semifinal").map((s) => [s.home, s.away]),
    [["s1", "s4"], ["s2", "s3"]]);
  assert.equal(four.filter((s) => s.stage === "final").length, 1);
  assert.equal(generateKnockoutSlots(teams(8)).length, 7);
  assert.throws(() => generateKnockoutSlots(teams(3)));
});

test("knockout progression slots", () => {
  assert.deepEqual(nextKnockoutSlot("semifinal", 0, 4), { stage: "final", position: 0, side: "home" });
  assert.deepEqual(nextKnockoutSlot("semifinal", 1, 4), { stage: "final", position: 0, side: "away" });
  assert.deepEqual(nextKnockoutSlot("quarterfinal", 3, 8), { stage: "semifinal", position: 1, side: "away" });
  assert.equal(nextKnockoutSlot("final", 0, 4), null);
});

test("validateResult rejects inconsistent input and accepts valid input", () => {
  const match = { stage: "league", teams: { home: "A", away: "B" }, details: { overs: 20 } };
  const side = (runs, balls = 120, wickets = 5) => ({ runs, balls, wickets });
  assert.throws(() => validateResult({ kind: "win", winner: "A", home: side(100), away: side(120) }, match), /does not match/);
  assert.throws(() => validateResult({ kind: "win", winner: "A", home: side(100), away: side(100) }, match), /level/);
  assert.throws(() => validateResult({ kind: "win", winner: "A", home: side(100, 130), away: side(90) }, match), /more than/);
  assert.throws(() => validateResult({ kind: "no_result" }, { ...match, stage: "final" }), /knockout/);
  const ok = validateResult({ kind: "win", winner: "A", home: side(120), away: side(100, 120, 10) }, match);
  assert.equal(ok.away.allOut, true);
  const koTie = validateResult({ kind: "tie", winner: "B", home: side(100), away: side(100) }, { ...match, stage: "final" });
  assert.equal(koTie.winner, "B");
});
