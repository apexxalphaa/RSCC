// GENERATED FILE. Edit shared/cricket/engine.js and run `node scripts/sync-cricket-engine.mjs`.
// RSCC cricket scoring engine.
//
// CANONICAL SOURCE. Pure and dependency free: a match is an ordered list of
// events and every total, scorecard and result is derived by replaying them.
// Run `node scripts/sync-cricket-engine.mjs` to copy this file into the
// backend and frontend; a test fails if the copies drift.
//
// Event types
//   innings_start  { striker, nonStriker, bowler }
//   ball           { runs, extra, extraRuns, wicket }
//   new_batter     { batter }
//   bowler_change  { bowler }
//   end_innings    { reason }
//   abandon        { note }
//   undo           {}            (removes the latest active event)
//
// Not yet supported (documented limitations): super overs, retired batters,
// penalty runs, DLS / reduced-overs targets, substitute fielders.

export class ScoringError extends Error {
  constructor(message) {
    super(message);
    this.name = "ScoringError";
    this.statusCode = 400;
  }
}

const fail = (message) => { throw new ScoringError(message); };

export const EXTRAS = ["wide", "noball", "bye", "legbye"];
export const WICKET_KINDS = [
  "bowled", "caught", "lbw", "stumped", "hit_wicket", "run_out", "obstructing_field", "hit_ball_twice",
];
const BOWLER_WICKETS = new Set(["bowled", "caught", "lbw", "stumped", "hit_wicket"]);
// Dismissals still possible off a no-ball, a wide or a free hit.
const UNBOWLED_WICKETS = { noball: ["run_out", "obstructing_field", "hit_ball_twice"], freehit: ["run_out", "obstructing_field", "hit_ball_twice"], wide: ["run_out", "stumped", "hit_wicket", "obstructing_field"] };

const other = (side) => (side === "home" ? "away" : "home");
const isInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

export const oversString = (legalBalls) => `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

/* ------------------------------------------------------------------ setup */

export function createState(config) {
  if (!config || !isInt(config.overs, 1, 100)) fail("Overs per innings must be a whole number");
  ["home", "away"].forEach((side) => {
    const team = config.teams?.[side];
    if (!team || !Array.isArray(team.players) || team.players.length < 2) {
      fail(`The ${side} side needs at least two players in its playing XI`);
    }
    if (new Set(team.players.map(String)).size !== team.players.length) fail(`The ${side} XI lists a player twice`);
  });
  if (!["home", "away"].includes(config.battingFirst)) fail("Batting side for the first innings is not set");

  return {
    config: {
      ...config,
      teams: {
        home: { ...config.teams.home, players: config.teams.home.players.map(String) },
        away: { ...config.teams.away, players: config.teams.away.players.map(String) },
      },
    },
    status: "awaiting_innings", // awaiting_innings | in_progress | innings_break | completed
    innings: [],
    result: null,
    awaiting: ["innings_start"],
  };
}

const current = (state) => {
  const inn = state.innings[state.innings.length - 1];
  return inn && !inn.completed ? inn : null;
};

const maxWickets = (state, side) => state.config.teams[side].players.length - 1;

/* ------------------------------------------------------------------ helpers */

const newBatter = (inn, id) => {
  inn.batters[id] = { id, order: inn.battingOrder.length + 1, runs: 0, balls: 0, fours: 0, sixes: 0, out: false, dismissal: null };
  inn.battingOrder.push(id);
};

const newBowler = (inn, id) => {
  if (!inn.bowlers[id]) {
    inn.bowlers[id] = { id, legalBalls: 0, runs: 0, wickets: 0, maidens: 0, wides: 0, noballs: 0, dots: 0 };
    inn.bowlingOrder.push(id);
  }
};

const openOver = (inn, bowler) => {
  inn.overs.push({ number: inn.overs.length + 1, bowler, balls: [], legalBalls: 0, bowlerRuns: 0, runs: 0, wickets: 0 });
};

const ballLabel = ({ extra, runs, extraRuns, wicket }) => {
  const parts = [];
  if (extra === "wide") parts.push(extraRuns ? `Wd+${extraRuns}` : "Wd");
  else if (extra === "noball") parts.push(runs || extraRuns ? `Nb+${runs + extraRuns}` : "Nb");
  else if (extra === "bye") parts.push(`B${extraRuns}`);
  else if (extra === "legbye") parts.push(`Lb${extraRuns}`);
  else parts.push(String(runs));
  if (wicket) parts.push("W");
  return parts.join(" ");
};

function finishInnings(state, inn, reason) {
  inn.completed = true;
  inn.endReason = reason;
  inn.awaiting = [];
  inn.freeHit = false;
  state.awaiting = [];
  if (state.innings.length === 1) {
    state.status = "innings_break";
    state.awaiting = ["innings_start"];
  } else {
    state.status = "completed";
    state.result = computeResult(state);
  }
}

export function computeResult(state) {
  const [first, second] = state.innings;
  if (!first || !second) return null;
  if (second.runs > first.runs) {
    return {
      kind: "win", winner: second.battingSide, by: "wickets",
      margin: maxWickets(state, second.battingSide) - second.wickets,
    };
  }
  if (second.runs === first.runs) return { kind: "tie", winner: null };
  return { kind: "win", winner: first.battingSide, by: "runs", margin: first.runs - second.runs };
}

/* ------------------------------------------------------------------ events */

function startInnings(state, e) {
  if (!state.awaiting.includes("innings_start")) fail("An innings cannot be started right now");
  const index = state.innings.length;
  const battingSide = index === 0 ? state.config.battingFirst : other(state.config.battingFirst);
  const bowlingSide = other(battingSide);
  const batXI = state.config.teams[battingSide].players;
  const bowlXI = state.config.teams[bowlingSide].players;
  const striker = String(e.striker);
  const nonStriker = String(e.nonStriker);
  const bowler = String(e.bowler);

  if (striker === nonStriker) fail("Striker and non-striker must be different players");
  if (!batXI.includes(striker) || !batXI.includes(nonStriker)) fail("Openers must come from the batting side's XI");
  if (!bowlXI.includes(bowler)) fail("The opening bowler must come from the fielding side's XI");

  const inn = {
    no: index + 1, battingSide, bowlingSide, runs: 0, wickets: 0, legalBalls: 0,
    extras: { wide: 0, noball: 0, bye: 0, legbye: 0 },
    batters: {}, battingOrder: [], bowlers: {}, bowlingOrder: [], overs: [], fow: [],
    partnerships: [], striker, nonStriker, bowler, lastOverBowler: null,
    freeHit: false, target: index === 1 ? state.innings[0].runs + 1 : null,
    awaiting: [], completed: false, endReason: null,
  };
  newBatter(inn, striker);
  newBatter(inn, nonStriker);
  newBowler(inn, bowler);
  openOver(inn, bowler);
  inn.partnerships.push({ batters: [striker, nonStriker], runs: 0, balls: 0, ended: false });

  state.innings.push(inn);
  state.status = "in_progress";
  state.awaiting = [];
}

function validateBall(state, inn, e) {
  const { runs, extra, extraRuns, wicket } = e;
  if (!isInt(runs, 0, 7)) fail("Runs off the bat must be between 0 and 7");
  if (!isInt(extraRuns, 0, 7)) fail("Extra runs must be between 0 and 7");
  if (extra && !EXTRAS.includes(extra)) fail("Unknown extra type");
  if (extra === "wide" && runs !== 0) fail("No runs come off the bat on a wide");
  if ((extra === "bye" || extra === "legbye") && (runs !== 0 || extraRuns < 1)) {
    fail("Byes and leg byes need at least one run and none off the bat");
  }
  if (!extra && extraRuns !== 0) fail("Extra runs need an extra type");

  if (!wicket) return;
  if (!WICKET_KINDS.includes(wicket.kind)) fail("Unknown dismissal type");
  const allowed = extra === "noball" ? UNBOWLED_WICKETS.noball
    : inn.freeHit ? UNBOWLED_WICKETS.freehit
      : extra === "wide" ? UNBOWLED_WICKETS.wide : null;
  if (allowed && !allowed.includes(wicket.kind)) {
    fail(`${wicket.kind.replace("_", " ")} is not possible ${extra === "noball" ? "off a no-ball" : inn.freeHit ? "on a free hit" : "off a wide"}`);
  }
  if ((wicket.kind === "caught" || wicket.kind === "stumped") && !wicket.fielder) fail("Choose the fielder for this dismissal");
  const bowlXI = state.config.teams[inn.bowlingSide].players;
  if (wicket.fielder && !bowlXI.includes(String(wicket.fielder))) fail("The fielder must be in the fielding side's XI");
  const out = String(wicket.playerOut ?? inn.striker);
  const onField = [inn.striker, inn.nonStriker];
  if (!onField.includes(out)) fail("The dismissed player must be one of the two batters at the crease");
  if (wicket.kind !== "run_out" && wicket.kind !== "obstructing_field" && out !== inn.striker) {
    fail("Only the striker can be dismissed this way");
  }
}

function scoreBall(state, raw) {
  const inn = current(state);
  if (!inn) fail("No innings is in progress");
  if (inn.awaiting.length) {
    fail(inn.awaiting.includes("batter") ? "Select the incoming batter first" : "Select the next bowler first");
  }

  const e = {
    runs: raw.runs ?? 0,
    extra: raw.extra || null,
    extraRuns: raw.extraRuns ?? 0,
    wicket: raw.wicket || null,
  };
  validateBall(state, inn, e);

  const legal = e.extra !== "wide" && e.extra !== "noball";
  const penalty = e.extra === "wide" || e.extra === "noball" ? 1 : 0;
  const total = e.extra === "wide" ? 1 + e.extraRuns
    : e.extra === "noball" ? 1 + e.runs + e.extraRuns
      : e.extra ? e.extraRuns : e.runs;
  // Runs physically run, for strike rotation. The wide/no-ball penalty is not run.
  const runsRun = e.extra === "wide" ? e.extraRuns
    : e.extra === "noball" ? e.runs + e.extraRuns
      : e.extra ? e.extraRuns : e.runs;
  const batRuns = e.extra === "wide" || e.extra === "bye" || e.extra === "legbye" ? 0 : e.runs;
  const bowlerRuns = e.extra === "wide" ? total
    : e.extra === "noball" ? 1 + e.runs
      : e.extra === "bye" || e.extra === "legbye" ? 0 : e.runs;

  const striker = inn.batters[inn.striker];
  const bowler = inn.bowlers[inn.bowler];
  const over = inn.overs[inn.overs.length - 1];

  // Totals
  inn.runs += total;
  if (legal) inn.legalBalls += 1;
  if (e.extra === "wide") inn.extras.wide += total;
  else if (e.extra === "noball") { inn.extras.noball += penalty; inn.extras.bye += e.extraRuns; }
  else if (e.extra === "bye") inn.extras.bye += e.extraRuns;
  else if (e.extra === "legbye") inn.extras.legbye += e.extraRuns;

  // Batter
  if (e.extra !== "wide") striker.balls += 1;
  striker.runs += batRuns;
  if (batRuns === 4) striker.fours += 1;
  if (batRuns === 6) striker.sixes += 1;

  // Bowler
  bowler.runs += bowlerRuns;
  if (legal) bowler.legalBalls += 1;
  if (e.extra === "wide") bowler.wides += 1;
  if (e.extra === "noball") bowler.noballs += 1;
  if (legal && bowlerRuns === 0) bowler.dots += 1;

  // Over record
  over.runs += total;
  over.bowlerRuns += bowlerRuns;
  if (legal) over.legalBalls += 1;
  over.balls.push({
    label: ballLabel(e), runs: total, legal, extra: e.extra, wicket: Boolean(e.wicket),
    boundary: batRuns === 4 || batRuns === 6 ? batRuns : 0,
  });

  // Partnership
  const partnership = inn.partnerships[inn.partnerships.length - 1];
  partnership.runs += total;
  if (legal) partnership.balls += 1;

  const strikerAtBall = inn.striker;

  // Strike rotation for runs run
  const swap = () => { [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker]; };
  if (runsRun % 2 === 1) swap();

  // Wicket
  let allOut = false;
  if (e.wicket) {
    const out = String(e.wicket.playerOut ?? strikerAtBall);
    // A catch taken after the batters crossed means the new batter is not on strike.
    if (e.wicket.kind === "caught" && e.wicket.crossed) swap();
    const dismissed = inn.batters[out];
    dismissed.out = true;
    dismissed.dismissal = {
      kind: e.wicket.kind,
      bowler: BOWLER_WICKETS.has(e.wicket.kind) ? inn.bowler : null,
      fielder: e.wicket.fielder ? String(e.wicket.fielder) : null,
    };
    if (BOWLER_WICKETS.has(e.wicket.kind)) bowler.wickets += 1;
    inn.wickets += 1;
    over.wickets += 1;
    inn.fow.push({ wicket: inn.wickets, runs: inn.runs, batter: dismissed.id, over: oversString(inn.legalBalls) });
    partnership.ended = true;

    if (inn.striker === dismissed.id) inn.striker = null;
    else if (inn.nonStriker === dismissed.id) inn.nonStriker = null;
    allOut = inn.wickets >= maxWickets(state, inn.battingSide);
    if (!allOut) inn.awaiting.push("batter");
  }

  // Free hit: awarded by a no-ball, survives wides, consumed by a legal ball.
  inn.freeHit = e.extra === "noball" ? true : legal ? false : inn.freeHit;

  // End of over
  let overEnded = false;
  if (legal && inn.legalBalls % 6 === 0) {
    overEnded = true;
    swap();
    if (over.bowlerRuns === 0) bowler.maidens += 1;
    inn.lastOverBowler = inn.bowler;
    inn.bowler = null;
  }

  // Innings completion
  const target = inn.target;
  if (allOut) return finishInnings(state, inn, "all_out");
  if (target !== null && inn.runs >= target) return finishInnings(state, inn, "target_reached");
  if (inn.legalBalls >= state.config.overs * 6) return finishInnings(state, inn, "overs_complete");
  if (overEnded) inn.awaiting.push("bowler");
  state.awaiting = [...inn.awaiting];
  return undefined;
}

function selectBatter(state, e) {
  const inn = current(state);
  if (!inn || !inn.awaiting.includes("batter")) fail("No batter is needed right now");
  const id = String(e.batter);
  if (!state.config.teams[inn.battingSide].players.includes(id)) fail("The batter must be in the batting side's XI");
  if (inn.batters[id]) fail("That player has already batted");
  newBatter(inn, id);
  if (inn.striker === null) inn.striker = id;
  else inn.nonStriker = id;
  const survivor = inn.striker === id ? inn.nonStriker : inn.striker;
  inn.partnerships.push({ batters: [survivor, id], runs: 0, balls: 0, ended: false });
  inn.awaiting = inn.awaiting.filter((a) => a !== "batter");
  state.awaiting = [...inn.awaiting];
}

function selectBowler(state, e) {
  const inn = current(state);
  if (!inn || !inn.awaiting.includes("bowler")) fail("A new bowler is only needed at the end of an over");
  const id = String(e.bowler);
  if (!state.config.teams[inn.bowlingSide].players.includes(id)) fail("The bowler must be in the fielding side's XI");
  if (id === inn.lastOverBowler) fail("The same bowler cannot bowl two overs in a row");
  const limit = state.config.maxOversPerBowler;
  if (limit && (inn.bowlers[id]?.legalBalls || 0) >= limit * 6) fail(`A bowler may bowl at most ${limit} overs`);
  newBowler(inn, id);
  inn.bowler = id;
  openOver(inn, id);
  inn.awaiting = inn.awaiting.filter((a) => a !== "bowler");
  state.awaiting = [...inn.awaiting];
}

export function applyEvent(state, event) {
  if (state.status === "completed") fail("This match is already complete");
  switch (event.type) {
    case "innings_start": return startInnings(state, event);
    case "ball": return scoreBall(state, event);
    case "new_batter": return selectBatter(state, event);
    case "bowler_change": return selectBowler(state, event);
    case "end_innings": {
      const inn = current(state);
      if (!inn) fail("No innings is in progress");
      return finishInnings(state, inn, event.reason === "time" ? "time" : "declared");
    }
    case "abandon":
      state.status = "completed";
      state.awaiting = [];
      state.result = { kind: "no_result", winner: null, note: String(event.note || "").slice(0, 200) };
      return undefined;
    default:
      return fail(`Unknown event type: ${event.type}`);
  }
}

/** Events that still count after applying undo markers. */
export function activeEvents(events) {
  const active = [];
  events.forEach((event) => {
    if (event.type === "undo") {
      if (!active.length) fail("There is nothing to undo");
      active.pop();
    } else {
      active.push(event);
    }
  });
  return active;
}

/** Build the full derived state from an ordered event list. Throws on any invalid event. */
export function replay(config, events) {
  const state = createState(config);
  activeEvents(events).forEach((event) => applyEvent(state, event));
  return state;
}

/** Same as replay, but reports the first bad event instead of throwing. */
export function tryReplay(config, events) {
  try {
    return { state: replay(config, events), error: null };
  } catch (error) {
    return { state: null, error: error.message };
  }
}

/* ------------------------------------------------------------------ views */

export const runRate = (runs, legalBalls) => (legalBalls ? Math.round((runs / (legalBalls / 6)) * 100) / 100 : 0);
export const strikeRate = (runs, balls) => (balls ? Math.round((runs / balls) * 10000) / 100 : 0);
export const economy = (runs, legalBalls) => runRate(runs, legalBalls);

/** Everything a scoreboard needs for the innings in progress (or the last one). */
export function summarize(state) {
  const inn = state.innings[state.innings.length - 1];
  if (!inn) return { status: state.status, awaiting: state.awaiting, result: state.result, innings: null };

  const totalBalls = state.config.overs * 6;
  const chasing = inn.target !== null;
  const ballsLeft = totalBalls - inn.legalBalls;
  const need = chasing ? inn.target - inn.runs : null;
  const partnership = inn.partnerships[inn.partnerships.length - 1];
  const currentOver = inn.overs[inn.overs.length - 1] || null;

  return {
    status: state.status,
    awaiting: state.awaiting,
    result: state.result,
    innings: {
      no: inn.no, battingSide: inn.battingSide, bowlingSide: inn.bowlingSide,
      runs: inn.runs, wickets: inn.wickets, overs: oversString(inn.legalBalls),
      legalBalls: inn.legalBalls, runRate: runRate(inn.runs, inn.legalBalls),
      target: inn.target, runsNeeded: need, ballsRemaining: ballsLeft,
      requiredRate: chasing && ballsLeft > 0 && need > 0 ? Math.round((need / (ballsLeft / 6)) * 100) / 100 : null,
      striker: inn.striker, nonStriker: inn.nonStriker, bowler: inn.bowler,
      freeHit: inn.freeHit, completed: inn.completed, endReason: inn.endReason,
      partnership: partnership ? { runs: partnership.runs, balls: partnership.balls, batters: partnership.batters } : null,
      currentOver: currentOver ? currentOver.balls : [],
      extrasTotal: Object.values(inn.extras).reduce((a, b) => a + b, 0),
    },
  };
}

export function resultText(state, names = { home: "Home", away: "Away" }) {
  const r = state.result;
  if (!r) return "";
  if (r.kind === "no_result") return "No result";
  if (r.kind === "tie") return "Match tied";
  const unit = r.by === "runs" ? "run" : "wicket";
  return `${names[r.winner]} won by ${r.margin} ${unit}${r.margin === 1 ? "" : "s"}`;
}
