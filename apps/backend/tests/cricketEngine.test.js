import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  replay, tryReplay, summarize, resultText, ScoringError, oversString, activeEvents,
} from "../utils/cricketEngine.js";

const players = (prefix, n) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);
const cfg = ({ overs = 20, n = 11, first = "home", ...rest } = {}) => ({
  overs, battingFirst: first, ...rest,
  teams: { home: { players: players("h", n) }, away: { players: players("a", n) } },
});

const start = (striker = "h1", nonStriker = "h2", bowler = "a1") => ({ type: "innings_start", striker, nonStriker, bowler });
const ball = (runs = 0, extra = {}) => ({ type: "ball", runs, ...extra });
const wd = (extraRuns = 0) => ball(0, { extra: "wide", extraRuns });
const nb = (runs = 0, extraRuns = 0) => ball(runs, { extra: "noball", extraRuns });
const bye = (n) => ball(0, { extra: "bye", extraRuns: n });
const lb = (n) => ball(0, { extra: "legbye", extraRuns: n });
const out = (kind, extra = {}) => ball(0, { wicket: { kind, ...extra } });
const dots = (n) => Array.from({ length: n }, () => ball(0));
const inn1 = (state) => state.innings[0];

test("a scored over: totals, strike rotation, end-of-over swap, bowler figures", () => {
  const s = replay(cfg(), [start(), ball(1), ball(4), ball(0), ball(2), ball(6), ball(1)]);
  const i = inn1(s);
  assert.equal(i.runs, 14);
  assert.equal(i.legalBalls, 6);
  assert.equal(i.batters.h1.runs, 1);
  assert.equal(i.batters.h1.balls, 1);
  assert.equal(i.batters.h2.runs, 13);
  assert.equal(i.batters.h2.balls, 5);
  assert.equal(i.batters.h2.fours, 1);
  assert.equal(i.batters.h2.sixes, 1);
  // odd last run swaps, over end swaps back: h2 on strike for next over
  assert.equal(i.striker, "h2");
  assert.equal(i.nonStriker, "h1");
  assert.deepEqual(s.awaiting, ["bowler"]);
  assert.equal(i.bowlers.a1.runs, 14);
  assert.equal(i.bowlers.a1.maidens, 0);
  assert.throws(() => replay(cfg(), [start(), ...dots(6), ball(1)]), /next bowler/);
});

test("maiden over; a wide in the over spoils the maiden", () => {
  const maiden = replay(cfg(), [start(), ...dots(6)]);
  assert.equal(inn1(maiden).bowlers.a1.maidens, 1);
  const spoiled = replay(cfg(), [start(), wd(), ...dots(6)]);
  assert.equal(inn1(spoiled).bowlers.a1.maidens, 0);
  assert.equal(inn1(spoiled).overs[0].legalBalls, 6);
});

test("byes and leg byes are not charged to the bowler or batter, but the ball is faced", () => {
  const s = replay(cfg(), [start(), bye(2), lb(1)]);
  const i = inn1(s);
  assert.equal(i.runs, 3);
  assert.equal(i.extras.bye, 2);
  assert.equal(i.extras.legbye, 1);
  assert.equal(i.bowlers.a1.runs, 0);
  assert.equal(i.batters.h1.runs + i.batters.h2.runs, 0);
  assert.equal(i.batters.h1.balls + i.batters.h2.balls, 2);
  assert.equal(i.legalBalls, 2);
  assert.equal(i.striker, "h2"); // 2 byes keep strike, 1 leg bye swaps
});

test("wide: 1 run plus runs run, not a legal ball, batter does not face it", () => {
  const s = replay(cfg(), [start(), wd(), wd(1)]);
  const i = inn1(s);
  assert.equal(i.runs, 3);
  assert.equal(i.legalBalls, 0);
  assert.equal(i.extras.wide, 3);
  assert.equal(i.bowlers.a1.runs, 3);
  assert.equal(i.bowlers.a1.wides, 2);
  assert.equal(i.batters.h1.balls + i.batters.h2.balls, 0);
  assert.equal(i.striker, "h2"); // the one run on the second wide swaps strike
});

test("no-ball: penalty + bat runs, bowler charged, batter faces it, free hit follows", () => {
  const s = replay(cfg(), [start(), nb(4)]);
  const i = inn1(s);
  assert.equal(i.runs, 5);
  assert.equal(i.legalBalls, 0);
  assert.equal(i.batters.h1.runs, 4);
  assert.equal(i.batters.h1.balls, 1);
  assert.equal(i.batters.h1.fours, 1);
  assert.equal(i.bowlers.a1.runs, 5);
  assert.equal(i.bowlers.a1.noballs, 1);
  assert.equal(i.freeHit, true);
});

test("free hit: only run-outs allowed, and it is consumed by the next legal ball", () => {
  const base = [start(), nb()];
  assert.throws(() => replay(cfg(), [...base, out("bowled")]), /free hit/);
  assert.throws(() => replay(cfg(), [...base, out("caught", { fielder: "a3" })]), /free hit/);
  const afterRunOut = replay(cfg(), [...base, out("run_out", { playerOut: "h1" })]);
  assert.equal(inn1(afterRunOut).wickets, 1);
  // free hit persists through a wide, ends after the next legal ball
  const s = replay(cfg(), [...base, wd(), ball(0)]);
  assert.equal(inn1(s).freeHit, false);
  assert.equal(inn1(replay(cfg(), [...base, wd()])).freeHit, true);
  // a no-ball dismissal list: bowled is impossible even without a free hit
  assert.throws(() => replay(cfg(), [start(), ball(0, { extra: "noball", wicket: { kind: "bowled" } })]), /no-ball/);
});

test("wicket: bowler credit, fall of wickets, incoming batter takes the crease, new partnership", () => {
  const events = [start(), ball(1), ball(3), out("bowled")];
  const s = replay(cfg(), events);
  const i = inn1(s);
  assert.equal(i.wickets, 1);
  assert.equal(i.bowlers.a1.wickets, 1);
  assert.deepEqual(i.fow[0], { wicket: 1, runs: 4, batter: "h1", over: "0.3" });
  assert.deepEqual(s.awaiting, ["batter"]);
  assert.throws(() => replay(cfg(), [...events, ball(1)]), /incoming batter/);

  const s2 = replay(cfg(), [...events, { type: "new_batter", batter: "h3" }]);
  const j = inn1(s2);
  assert.equal(j.striker, "h3");
  assert.equal(j.nonStriker, "h2");
  assert.equal(j.batters.h1.out, true);
  assert.equal(j.batters.h1.dismissal.kind, "bowled");
  assert.deepEqual(j.partnerships.at(-1).batters, ["h2", "h3"]);
  assert.equal(j.partnerships.at(-1).runs, 0);
  assert.equal(j.partnerships[0].runs, 4);
  assert.throws(() => replay(cfg(), [...events, { type: "new_batter", batter: "h1" }]), /already batted/);
  assert.throws(() => replay(cfg(), [...events, { type: "new_batter", batter: "a3" }]), /batting side/);
});

test("run out: no bowler credit, either batter can be out, runs completed count", () => {
  const s = replay(cfg(), [start(), ball(1, { wicket: { kind: "run_out", playerOut: "h2", fielder: "a4" } })]);
  const i = inn1(s);
  assert.equal(i.runs, 1);
  assert.equal(i.bowlers.a1.wickets, 0);
  assert.equal(i.batters.h2.out, true);
  assert.equal(i.batters.h2.dismissal.bowler, null);
  assert.equal(i.batters.h1.runs, 1);
  // 1 run swapped them, so the dismissed h2 stood at the striker end; the new batter takes that end
  const s2 = replay(cfg(), [start(), ball(1, { wicket: { kind: "run_out", playerOut: "h2" } }), { type: "new_batter", batter: "h3" }]);
  assert.equal(inn1(s2).striker, "h3");
  assert.equal(inn1(s2).nonStriker, "h1");
});

test("dismissal validation", () => {
  assert.throws(() => replay(cfg(), [start(), out("caught")]), /fielder/);
  assert.throws(() => replay(cfg(), [start(), out("stumped")]), /fielder/);
  assert.throws(() => replay(cfg(), [start(), out("caught", { fielder: "h5" })]), /fielding side/);
  assert.throws(() => replay(cfg(), [start(), out("bowled", { playerOut: "h2" })]), /striker/);
  assert.throws(() => replay(cfg(), [start(), out("run_out", { playerOut: "h9" })]), /crease/);
  assert.throws(() => replay(cfg(), [start(), out("teleported")]), /Unknown dismissal/);
  // stumped is allowed off a wide, bowled is not
  assert.doesNotThrow(() => replay(cfg(), [start(), ball(0, { extra: "wide", wicket: { kind: "stumped", fielder: "a2" } })]));
  assert.throws(() => replay(cfg(), [start(), ball(0, { extra: "wide", wicket: { kind: "bowled" } })]), /wide/);
});

test("caught where the batters crossed puts the new batter at the non-striker end", () => {
  const s = replay(cfg(), [start(), ball(0, { wicket: { kind: "caught", fielder: "a5", crossed: true } }), { type: "new_batter", batter: "h3" }]);
  assert.equal(inn1(s).striker, "h2");
  assert.equal(inn1(s).nonStriker, "h3");
});

test("wicket on the last ball of an over: new batter ends up at the non-striker end", () => {
  const s = replay(cfg(), [start(), ...dots(5), out("bowled"), { type: "new_batter", batter: "h3" }]);
  const i = inn1(s);
  assert.equal(i.striker, "h2");
  assert.equal(i.nonStriker, "h3");
  assert.deepEqual(s.awaiting, ["bowler"]);
});

test("all out ends the innings (XI of 3 -> 2 wickets)", () => {
  const events = [start(), out("bowled"), { type: "new_batter", batter: "h3" }, out("lbw")];
  const s = replay(cfg({ n: 3 }), events);
  assert.equal(inn1(s).completed, true);
  assert.equal(inn1(s).endReason, "all_out");
  assert.equal(s.status, "innings_break");
  assert.deepEqual(s.awaiting, ["innings_start"]);
});

test("bowler change rules", () => {
  const over1 = [start(), ...dots(6)];
  assert.throws(() => replay(cfg(), [...over1, { type: "bowler_change", bowler: "a1" }]), /two overs in a row/);
  assert.throws(() => replay(cfg(), [...over1, { type: "bowler_change", bowler: "h4" }]), /fielding side/);
  assert.throws(() => replay(cfg(), [start(), { type: "bowler_change", bowler: "a2" }]), /end of an over/);
  const s = replay(cfg(), [...over1, { type: "bowler_change", bowler: "a2" }, ball(1)]);
  assert.equal(inn1(s).bowlers.a2.runs, 1);
  assert.equal(inn1(s).overs.length, 2);
  // over limit
  const limited = cfg({ maxOversPerBowler: 1 });
  assert.throws(() => replay(limited, [start(), ...dots(6), { type: "bowler_change", bowler: "a2" }, ...dots(6), { type: "bowler_change", bowler: "a1" }]), /at most 1/);
});

test("innings ends when the overs are bowled; chase win by wickets", () => {
  const first = [start(), ball(6), ...dots(5)]; // 1-over match: 6 runs
  const s1 = replay(cfg({ overs: 1 }), first);
  assert.equal(s1.status, "innings_break");
  assert.equal(inn1(s1).endReason, "overs_complete");

  const second = { type: "innings_start", striker: "a1", nonStriker: "a2", bowler: "h1" };
  const mid = replay(cfg({ overs: 1 }), [...first, second]);
  assert.equal(mid.innings[1].target, 7);
  assert.equal(summarize(mid).innings.runsNeeded, 7);

  const won = replay(cfg({ overs: 1 }), [...first, second, ball(6), ball(1)]);
  assert.equal(won.status, "completed");
  assert.deepEqual(won.result, { kind: "win", winner: "away", by: "wickets", margin: 10 });
  assert.equal(resultText(won, { home: "Lions", away: "Tigers" }), "Tigers won by 10 wickets");
  assert.throws(() => replay(cfg({ overs: 1 }), [...first, second, ball(6), ball(1), ball(1)]), /already complete/);
});

test("win by runs, tie, and wickets-remaining margin", () => {
  const first = [start(), ball(6), ...dots(5)];
  const second = { type: "innings_start", striker: "a1", nonStriker: "a2", bowler: "h1" };
  const lost = replay(cfg({ overs: 1 }), [...first, second, ball(2), ...dots(5)]);
  assert.deepEqual(lost.result, { kind: "win", winner: "home", by: "runs", margin: 4 });
  assert.equal(resultText(lost, { home: "Lions", away: "Tigers" }), "Lions won by 4 runs");

  const tie = replay(cfg({ overs: 1 }), [...first, second, ball(6), ...dots(5)]);
  assert.equal(tie.result.kind, "tie");

  const chasedWithWicket = replay(cfg({ overs: 1 }), [
    ...first, second, out("bowled"), { type: "new_batter", batter: "a3" }, ball(6), ball(1),
  ]);
  assert.equal(chasedWithWicket.result.margin, 9);
  assert.equal(resultText(chasedWithWicket, { home: "H", away: "A" }), "A won by 9 wickets");
});

test("declare, and abandon produce a no result", () => {
  const declared = replay(cfg(), [start(), ball(4), { type: "end_innings", reason: "declared" }]);
  assert.equal(declared.status, "innings_break");
  assert.equal(inn1(declared).endReason, "declared");
  const abandoned = replay(cfg(), [start(), ball(4), { type: "abandon", note: "Rain" }]);
  assert.equal(abandoned.status, "completed");
  assert.equal(abandoned.result.kind, "no_result");
});

test("innings start validation", () => {
  assert.throws(() => replay(cfg(), [start("h1", "h1")]), /different/);
  assert.throws(() => replay(cfg(), [start("a1", "h2")]), /batting side/);
  assert.throws(() => replay(cfg(), [start("h1", "h2", "h3")]), /fielding side/);
  assert.throws(() => replay(cfg(), [start(), start()]), /cannot be started/);
  assert.throws(() => replay(cfg(), [ball(1)]), /No innings/);
  assert.throws(() => replay(cfg({ n: 1 }), []), /at least two/);
  // toss: away bats first
  const s = replay(cfg({ first: "away" }), [start("a1", "a2", "h1")]);
  assert.equal(inn1(s).battingSide, "away");
});

test("ball input validation", () => {
  assert.throws(() => replay(cfg(), [start(), ball(9)]), /between 0 and 7/);
  assert.throws(() => replay(cfg(), [start(), ball(1.5)]), /between 0 and 7/);
  assert.throws(() => replay(cfg(), [start(), ball(1, { extra: "wide" })]), /wide/);
  assert.throws(() => replay(cfg(), [start(), ball(0, { extra: "bye", extraRuns: 0 })]), /at least one/);
  assert.throws(() => replay(cfg(), [start(), ball(0, { extraRuns: 2 })]), /extra type/);
});

test("undo removes the latest event, including wickets and over ends; undo of nothing fails", () => {
  const base = [start(), ball(4), ball(1)];
  const undone = replay(cfg(), [...base, ball(6), { type: "undo" }]);
  const plain = replay(cfg(), base);
  assert.deepEqual(undone, plain);

  const wicketUndone = replay(cfg(), [...base, out("bowled"), { type: "undo" }]);
  assert.deepEqual(wicketUndone, plain);

  const overEndUndone = replay(cfg(), [start(), ...dots(5), ball(0), { type: "undo" }]);
  assert.deepEqual(overEndUndone, replay(cfg(), [start(), ...dots(5)]));
  assert.equal(overEndUndone.awaiting.length, 0);

  const twice = replay(cfg(), [...base, ball(2), ball(3), { type: "undo" }, { type: "undo" }]);
  assert.deepEqual(twice, plain);
  assert.throws(() => replay(cfg(), [{ type: "undo" }]), /nothing to undo/);
  assert.equal(activeEvents([start(), ball(1), { type: "undo" }]).length, 1);
});

test("summarize: run rates, required rate, current over, partnership", () => {
  const s = replay(cfg({ overs: 5 }), [start(), ball(4), ball(2), wd(), ball(1)]);
  const sum = summarize(s).innings;
  assert.equal(sum.runs, 8);
  assert.equal(sum.overs, "0.3");
  assert.equal(sum.runRate, 16);
  assert.deepEqual(sum.currentOver.map((b) => b.label), ["4", "2", "Wd", "1"]);
  assert.equal(sum.partnership.runs, 8);
  assert.equal(sum.partnership.balls, 3);
  assert.equal(oversString(23), "3.5");
});

test("tryReplay reports instead of throwing", () => {
  assert.equal(tryReplay(cfg(), [ball(1)]).state, null);
  assert.match(tryReplay(cfg(), [ball(1)]).error, /No innings/);
  assert.ok(new ScoringError("x") instanceof Error);
});

// Deterministic pseudo random so failures reproduce.
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

test("property: random valid matches keep every scorecard invariant", () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const rand = rng(seed);
    const config = cfg({ overs: 3 + Math.floor(rand() * 4), n: 4 + Math.floor(rand() * 8) });
    const events = [];
    const next = (e) => { events.push(e); return replay(config, events); };
    let state = next(start());

    for (let guard = 0; guard < 600 && state.status !== "completed"; guard += 1) {
      const inn = state.innings.at(-1);
      if (state.status === "innings_break") {
        state = next({ type: "innings_start", striker: "a1", nonStriker: "a2", bowler: "h1" });
        continue;
      }
      if (state.awaiting.includes("batter")) {
        const used = Object.keys(inn.batters);
        state = next({ type: "new_batter", batter: config.teams[inn.battingSide].players.find((p) => !used.includes(p)) });
        continue;
      }
      if (state.awaiting.includes("bowler")) {
        const pool = config.teams[inn.bowlingSide].players.filter((p) => p !== inn.lastOverBowler);
        state = next({ type: "bowler_change", bowler: pool[Math.floor(rand() * pool.length)] });
        continue;
      }
      const r = rand();
      let e;
      if (r < 0.06) e = wd(Math.floor(rand() * 2));
      else if (r < 0.1) e = nb(Math.floor(rand() * 5), 0);
      else if (r < 0.14) e = bye(1 + Math.floor(rand() * 2));
      else if (r < 0.17) e = lb(1);
      else if (r < 0.27 && !inn.freeHit) e = out("bowled");
      else if (r < 0.3) e = ball(0, { wicket: { kind: "run_out", playerOut: inn.nonStriker } });
      else e = ball([0, 0, 1, 1, 2, 3, 4, 6][Math.floor(rand() * 8)]);
      state = next(e);
    }

    // Replaying the stored log from scratch must reproduce the same state.
    assert.deepEqual(replay(config, events), state);

    state.innings.forEach((i) => {
      const batterRuns = Object.values(i.batters).reduce((a, b) => a + b.runs, 0);
      const extras = Object.values(i.extras).reduce((a, b) => a + b, 0);
      assert.equal(batterRuns + extras, i.runs, `seed ${seed}: batter runs + extras = total`);

      const bowlerRuns = Object.values(i.bowlers).reduce((a, b) => a + b.runs, 0);
      // The generator never adds byes to a no-ball, so everything except byes and leg byes is the bowler's.
      assert.equal(bowlerRuns, i.runs - i.extras.bye - i.extras.legbye, `seed ${seed}: bowler runs`);

      assert.equal(Object.values(i.bowlers).reduce((a, b) => a + b.legalBalls, 0), i.legalBalls);
      assert.equal(i.overs.reduce((a, o) => a + o.runs, 0), i.runs);
      assert.equal(i.fow.length, i.wickets);
      assert.ok(i.wickets <= config.teams[i.battingSide].players.length - 1);
      assert.ok(i.legalBalls <= config.overs * 6);
      assert.equal(Object.values(i.batters).filter((b) => b.out).length, i.wickets);
    });
    if (state.status === "completed") assert.ok(state.result);
  }
});

test("the frontend and backend engine copies match the canonical shared engine", () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
  const canonical = read("../../../shared/cricket/engine.js");
  assert.ok(read("../utils/cricketEngine.js").endsWith(canonical), "backend copy is stale: run node scripts/sync-cricket-engine.mjs");
  assert.ok(read("../../frontend/src/utils/cricketEngine.js").endsWith(canonical), "frontend copy is stale: run node scripts/sync-cricket-engine.mjs");
});
