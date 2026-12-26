// Pure tournament logic: no database access, safe to unit test and to reuse
// from the scoring/sync engine later.

export const DEFAULT_POINTS_RULES = { win: 2, tie: 1, noResult: 1, loss: 0 };

export const KNOCKOUT_STAGES = {
  2: ["final"],
  4: ["semifinal", "final"],
  8: ["quarterfinal", "semifinal", "final"],
};

// Seed pairings per size, ordered so seeds 1 and 2 can only meet in the final.
const SEED_PAIRS = {
  2: [[1, 2]],
  4: [[1, 4], [2, 3]],
  8: [[1, 8], [4, 5], [2, 7], [3, 6]],
};

const id = (value) => String(value?._id ?? value);

const fail = (message) => {
  const error = new Error(message);
  error.statusCode = 400;
  throw error;
};

/**
 * Circle-method round robin. Odd team counts get a bye (no fixture emitted).
 * `legs` = 2 produces a mirrored second half with home/away swapped.
 */
export function generateRoundRobin(teamIds, legs = 1) {
  const teams = [...teamIds];
  if (teams.length < 2) return [];
  if (new Set(teams.map(id)).size !== teams.length) {
    throw new Error("Duplicate teams in round robin");
  }
  if (teams.length % 2 === 1) teams.push(null);

  const n = teams.length;
  const roundsPerLeg = n - 1;
  const firstLeg = [];

  let rotation = [...teams];
  for (let round = 0; round < roundsPerLeg; round += 1) {
    for (let i = 0; i < n / 2; i += 1) {
      const a = rotation[i];
      const b = rotation[n - 1 - i];
      if (a === null || b === null) continue;
      // Alternate home/away between rounds so no side is always "home".
      const flip = (round + i) % 2 === 1;
      firstLeg.push({ round: round + 1, home: flip ? b : a, away: flip ? a : b });
    }
    rotation = [rotation[0], rotation[n - 1], ...rotation.slice(1, n - 1)];
  }

  const fixtures = [...firstLeg];
  for (let leg = 2; leg <= legs; leg += 1) {
    firstLeg.forEach((fixture) => {
      const swap = leg % 2 === 0;
      fixtures.push({
        round: fixture.round + roundsPerLeg * (leg - 1),
        home: swap ? fixture.away : fixture.home,
        away: swap ? fixture.home : fixture.away,
      });
    });
  }
  return fixtures;
}

const emptyRow = (team) => ({
  team, played: 0, won: 0, lost: 0, tied: 0, noResult: 0, points: 0,
  runsFor: 0, ballsFaced: 0, runsAgainst: 0, ballsBowled: 0, nrr: 0,
});

/**
 * Net run rate = runs scored / overs faced - runs conceded / overs bowled.
 * A side that was bowled out is charged the full quota of overs.
 */
export function netRunRate(row) {
  if (!row.ballsFaced || !row.ballsBowled) return 0;
  const value = row.runsFor / (row.ballsFaced / 6) - row.runsAgainst / (row.ballsBowled / 6);
  return Math.round(value * 1000) / 1000;
}

const chargedBalls = (side, maxBalls) => (side.allOut ? maxBalls : side.balls || 0);

/**
 * Points table derived ONLY from completed league matches that carry a result.
 * Re-running it on the same data always gives the same table, so recording a
 * result twice can never double-count points.
 */
export function computePointsTable(teamIds, matches, rules = DEFAULT_POINTS_RULES) {
  const rows = new Map(teamIds.map((team) => [id(team), emptyRow(team)]));

  matches
    .filter((m) => m.stage === "league" && m.status === "Completed" && m.result?.kind)
    .forEach((m) => {
      const home = rows.get(id(m.teams?.home));
      const away = rows.get(id(m.teams?.away));
      if (!home || !away) return;

      home.played += 1;
      away.played += 1;
      const { kind } = m.result;

      if (kind === "no_result") {
        home.noResult += 1;
        away.noResult += 1;
        home.points += rules.noResult;
        away.points += rules.noResult;
        return;
      }

      const maxBalls = (m.details?.overs || 0) * 6;
      const h = m.result.home || {};
      const a = m.result.away || {};
      home.runsFor += h.runs || 0;
      home.ballsFaced += chargedBalls(h, maxBalls);
      home.runsAgainst += a.runs || 0;
      home.ballsBowled += chargedBalls(a, maxBalls);
      away.runsFor += a.runs || 0;
      away.ballsFaced += chargedBalls(a, maxBalls);
      away.runsAgainst += h.runs || 0;
      away.ballsBowled += chargedBalls(h, maxBalls);

      if (kind === "tie") {
        home.tied += 1;
        away.tied += 1;
        home.points += rules.tie;
        away.points += rules.tie;
        return;
      }

      const [won, lost] = id(m.result.winner) === id(m.teams.home) ? [home, away] : [away, home];
      won.won += 1;
      lost.lost += 1;
      won.points += rules.win;
      lost.points += rules.loss;
    });

  const table = [...rows.values()].map((row) => ({ ...row, nrr: netRunRate(row) }));
  table.sort((x, y) =>
    y.points - x.points || y.won - x.won || y.nrr - x.nrr || id(x.team).localeCompare(id(y.team)));
  return table.map((row, index) => ({ ...row, position: index + 1 }));
}

/** Slots for a knockout bracket seeded 1..n. Later stages start empty. */
export function generateKnockoutSlots(seeds) {
  const size = seeds.length;
  const stages = KNOCKOUT_STAGES[size];
  if (!stages) throw new Error("Knockout needs 2, 4 or 8 qualified teams");

  const slots = SEED_PAIRS[size].map(([a, b], position) => ({
    stage: stages[0], position, home: seeds[a - 1], away: seeds[b - 1],
  }));
  let matchesInStage = size / 4;
  for (let s = 1; s < stages.length; s += 1) {
    for (let position = 0; position < matchesInStage; position += 1) {
      slots.push({ stage: stages[s], position, home: null, away: null });
    }
    matchesInStage /= 2;
  }
  return slots;
}

/** Where the winner of a knockout match goes next, or null after the final. */
export function nextKnockoutSlot(stage, position, size) {
  const stages = KNOCKOUT_STAGES[size];
  const index = stages ? stages.indexOf(stage) : -1;
  if (index < 0 || index === stages.length - 1) return null;
  return {
    stage: stages[index + 1],
    position: Math.floor(position / 2),
    side: position % 2 === 0 ? "home" : "away",
  };
}

/** Validate and normalise a manually recorded result. Throws a 400 on bad input. */
export function validateResult(input, match) {
  const kind = input?.kind;
  if (!["win", "tie", "no_result"].includes(kind)) fail("Result type must be win, tie or no_result");

  const knockout = Boolean(match.stage) && match.stage !== "league";
  if (knockout && kind === "no_result") {
    fail("A knockout match needs a winner; reschedule it instead of recording no result");
  }
  if (!match.teams?.home || !match.teams?.away) {
    fail("Both teams must be decided before a result can be recorded");
  }

  const homeId = id(match.teams.home);
  const awayId = id(match.teams.away);
  const result = { kind, note: String(input.note || "").slice(0, 300) };

  if (kind !== "no_result") {
    const maxBalls = (match.details?.overs || 0) * 6;
    ["home", "away"].forEach((side) => {
      const s = input[side] || {};
      const runs = Number(s.runs);
      const wickets = Number(s.wickets);
      const balls = Number(s.balls);
      if (![runs, wickets, balls].every(Number.isInteger) || runs < 0 || wickets < 0 || wickets > 10 || balls < 0) {
        fail(`Enter valid runs, wickets and balls for the ${side} side`);
      }
      if (balls > maxBalls) fail(`The ${side} side cannot face more than ${match.details.overs} overs`);
      result[side] = { runs, wickets, balls, allOut: wickets === 10 };
    });
  }

  if (kind === "win" || (kind === "tie" && knockout)) {
    const winner = id(input.winner);
    if (![homeId, awayId].includes(winner)) fail("Winner must be one of the two teams");
    if (kind === "win") {
      const { home, away } = result;
      if (home.runs === away.runs) fail("Scores are level; record a tie instead");
      if ((home.runs > away.runs ? homeId : awayId) !== winner) fail("Winner does not match the scores entered");
    }
    result.winner = winner;
    if (kind === "tie") result.tieBreak = String(input.tieBreak || "Super over").slice(0, 100);
  } else if (kind === "tie" && result.home.runs !== result.away.runs) {
    fail("Scores are not level; this cannot be a tie");
  }
  return result;
}
