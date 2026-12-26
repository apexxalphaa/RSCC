import { strikeRate, oversString } from "../../utils/cricketEngine";

export const nameOf = (players, id) => (id && players?.[id]?.name) || "—";

export const sideName = (match, side) => match.teams[side]?.name || (side === "home" ? "Home" : "Away");
export const sideShort = (match, side) => match.teams[side]?.shortName || sideName(match, side);
export const sideNames = (match) => ({ home: sideName(match, "home"), away: sideName(match, "away") });

const KIND_TEXT = {
  bowled: "b", lbw: "lbw b", hit_wicket: "hit wicket b", caught: "c", stumped: "st",
  run_out: "run out", obstructing_field: "obstructing the field", hit_ball_twice: "hit the ball twice",
};

export function dismissalText(players, batter) {
  if (!batter.out) return "not out";
  const { kind, bowler, fielder } = batter.dismissal;
  const b = nameOf(players, bowler);
  const f = nameOf(players, fielder);
  if (kind === "caught") return fielder && fielder === bowler ? `c & b ${b}` : `c ${f} b ${b}`;
  if (kind === "stumped") return `st ${f} b ${b}`;
  if (kind === "run_out") return fielder ? `run out (${f})` : "run out";
  if (bowler) return `${KIND_TEXT[kind]} ${b}`;
  return KIND_TEXT[kind] || kind;
}

export const batterStrikeRate = (b) => (b.balls ? strikeRate(b.runs, b.balls).toFixed(1) : "-");
export const bowlerOvers = (b) => oversString(b.legalBalls);
export const bowlerEconomy = (b) => (b.legalBalls ? ((b.runs / b.legalBalls) * 6).toFixed(2) : "-");

export const WICKET_LABEL = {
  bowled: "Bowled", caught: "Caught", lbw: "LBW", stumped: "Stumped", run_out: "Run out",
  hit_wicket: "Hit wicket", obstructing_field: "Obstructing the field", hit_ball_twice: "Hit the ball twice",
};

// Plain-language description of an event, for confirmations and the activity log.
export function describeEvent(players, event) {
  switch (event.type) {
    case "ball": {
      const parts = [];
      if (event.extra === "wide") parts.push(event.extraRuns ? `Wide + ${event.extraRuns}` : "Wide");
      else if (event.extra === "noball") parts.push(`No ball${event.runs ? ` + ${event.runs} off the bat` : ""}`);
      else if (event.extra === "bye") parts.push(`${event.extraRuns} bye${event.extraRuns > 1 ? "s" : ""}`);
      else if (event.extra === "legbye") parts.push(`${event.extraRuns} leg bye${event.extraRuns > 1 ? "s" : ""}`);
      else parts.push(event.runs === 0 ? "Dot ball" : `${event.runs} run${event.runs > 1 ? "s" : ""}`);
      if (event.wicket) parts.push(`WICKET (${WICKET_LABEL[event.wicket.kind]})`);
      return parts.join(" · ");
    }
    case "new_batter": return `New batter: ${nameOf(players, event.batter)}`;
    case "bowler_change": return `New bowler: ${nameOf(players, event.bowler)}`;
    case "innings_start": return "Innings started";
    case "end_innings": return "Innings closed";
    case "abandon": return "Match abandoned";
    default: return event.type;
  }
}

export const chipTone = (ball) => {
  if (ball.wicket) return "bg-red-600 text-white";
  if (ball.boundary === 6) return "bg-violet-600 text-white";
  if (ball.boundary === 4) return "bg-emerald-600 text-white";
  if (ball.extra) return "bg-amber-100 text-amber-800";
  if (ball.runs === 0) return "bg-slate-100 text-slate-500";
  return "bg-blue-50 text-rscc-blue";
};
