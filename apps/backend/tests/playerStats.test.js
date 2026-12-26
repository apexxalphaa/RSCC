import test from "node:test";
import assert from "node:assert/strict";
import { replay } from "../utils/cricketEngine.js";
import { matchContributions, aggregatePlayer, leaderboards } from "../utils/playerStats.js";

const ids = (p, n) => Array.from({ length: n }, (_, i) => `${p}${i + 1}`);
const config = { overs: 2, battingFirst: "home", teams: { home: { id: "T1", players: ids("h", 4) }, away: { id: "T2", players: ids("a", 4) } } };
const ball = (runs = 0, x = {}) => ({ type: "ball", runs, ...x });

// Innings 1 (home): h1 hits 4, 6, wide, 1(h1->h2 strike), ... then caught
const log = [
  { type: "innings_start", striker: "h1", nonStriker: "h2", bowler: "a1" },
  ball(4), ball(6), ball(0, { extra: "wide", extraRuns: 0 }), ball(1), ball(0),
  ball(0, { wicket: { kind: "caught", fielder: "a2" } }), // h2 on strike? determined by engine; dismissed id read below
  { type: "new_batter", batter: "h3" },
];

test("contributions follow the engine state exactly (batting, bowling, fielding)", () => {
  const state = replay(config, log);
  const c = Object.fromEntries(matchContributions(state, config).map((x) => [x.player, x]));
  const inn = state.innings[0];

  // every XI member is credited with playing
  assert.equal(Object.keys(c).length, 8);
  // batting mirrors engine
  for (const b of Object.values(inn.batters)) {
    assert.equal(c[b.id].batting.runs, b.runs);
    assert.equal(c[b.id].batting.balls, b.balls);
  }
  // bowling mirrors engine; a1 delivered 6 balls, 5 legal
  assert.equal(c.a1.bowling.legalBalls, 5);
  assert.equal(c.a1.bowling.wickets, 1);
  assert.equal(c.a1.bowling.runs, inn.runs);
  // catch credited to the fielder, not the bowler
  assert.equal(c.a2.fielding.catches, 1);
  assert.equal(c.a1.fielding.catches, 0);
  // non-participants have nulls
  assert.equal(c.a3.batting, null);
  assert.equal(c.a3.bowling, null);
  // conservation: batter runs + extras = innings runs
  const batRuns = Object.values(inn.batters).reduce((s, b) => s + b.runs, 0);
  assert.equal(batRuns + Object.values(inn.extras).reduce((a, b) => a + b, 0), inn.runs);
});

test("aggregation: average excludes not-outs, highest score marks not-out, milestones, ducks", () => {
  const mk = (runs, balls, out) => ({ batting: { runs, balls, fours: 0, sixes: 0, out }, bowling: null, fielding: { catches: 0, stumpings: 0, runOuts: 0 } });
  const s = aggregatePlayer([mk(50, 30, true), mk(100, 60, false), mk(0, 2, true), mk(7, 5, false)]);
  assert.equal(s.matches, 4);
  assert.equal(s.batting.innings, 4);
  assert.equal(s.batting.notOuts, 2);
  assert.equal(s.batting.runs, 157);
  assert.equal(s.batting.average, 78.5); // 157 / 2 dismissals
  assert.equal(s.batting.highestText, "100*");
  assert.equal(s.batting.fifties, 1);
  assert.equal(s.batting.hundreds, 1);
  assert.equal(s.batting.ducks, 1);
  assert.equal(s.batting.strikeRate, Math.round((157 / 97) * 10000) / 100);
  // never out -> no average, not zero
  assert.equal(aggregatePlayer([mk(10, 5, false)]).batting.average, null);
  // never batted -> nothing invented
  const none = aggregatePlayer([{ batting: null, bowling: null, fielding: { catches: 0, stumpings: 0, runOuts: 0 } }]);
  assert.equal(none.batting.strikeRate, null);
  assert.equal(none.batting.highestText, null);
  assert.equal(none.bowling.economy, null);
});

test("bowling aggregation: overs string, economy, average, best figures, hauls", () => {
  const w = (legalBalls, runs, wickets) => ({ batting: null, bowling: { legalBalls, runs, wickets, maidens: 0, wides: 0, noballs: 0, dots: 0 }, fielding: { catches: 0, stumpings: 0, runOuts: 0 } });
  const s = aggregatePlayer([w(24, 20, 5), w(23, 30, 2), w(24, 18, 5), w(12, 10, 4)]);
  assert.equal(s.bowling.overs, "13.5");
  assert.equal(s.bowling.legalBalls, 83);
  assert.equal(s.bowling.wickets, 16);
  assert.equal(s.bowling.fiveWickets, 2);
  assert.equal(s.bowling.fourWickets, 1);
  assert.equal(s.bowling.bestText, "5/18"); // same wickets: fewer runs wins
  assert.equal(s.bowling.economy, Math.round((78 / (83 / 6)) * 100) / 100);
  assert.equal(s.bowling.average, Math.round((78 / 16) * 100) / 100);
});

test("leaderboards need a minimum sample for rate stats and break ties by name", () => {
  const row = (name, bat, bowl, field = 0) => ({
    player: name, name,
    batting: { runs: 0, balls: 0, sixes: 0, strikeRate: null, ...bat },
    bowling: { legalBalls: 0, wickets: 0, economy: null, ...bowl },
    fielding: { dismissals: field },
  });
  const lb = leaderboards([
    row("Zed", { runs: 50, balls: 10, strikeRate: 500 }, {}),
    row("Amy", { runs: 50, balls: 40, strikeRate: 125 }, { legalBalls: 12, wickets: 2, economy: 0.5 }),
    row("Bob", { runs: 30, balls: 30, strikeRate: 100, sixes: 3 }, { legalBalls: 24, wickets: 1, economy: 6 }, 2),
  ]);
  assert.deepEqual(lb.runs.map((r) => r.name), ["Amy", "Zed", "Bob"]); // tie on 50 -> alphabetical
  assert.deepEqual(lb.strikeRate.map((r) => r.name), ["Amy", "Bob"]); // Zed: only 10 balls
  assert.deepEqual(lb.economy.map((r) => r.name), ["Bob"]); // Amy: only 2 overs bowled < 3
  assert.deepEqual(lb.wickets.map((r) => r.name), ["Amy", "Bob"]);
  assert.deepEqual(lb.fielding.map((r) => r.name), ["Bob"]);
  assert.deepEqual(lb.sixes.map((r) => r.name), ["Bob"]);
});
