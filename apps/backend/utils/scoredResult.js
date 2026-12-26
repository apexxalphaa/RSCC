// Pure: turns a finished scoring state (from the cricket engine) into the
// result shape the tournament points table understands.

/**
 * @param state  engine state from replay()
 * @param config engine config ({ teams: { home: { id }, away: { id } } })
 * @returns null while the match is unfinished, otherwise
 *   { kind: "win" | "tie" | "no_result", winner?, home?, away?, note }
 *   A tie has no winner: knockout ties need a person to supply the tie-break.
 */
export function resultFromScoring(state, config) {
  const outcome = state?.result;
  if (!outcome) return null;
  if (outcome.kind === "no_result") return { kind: "no_result", note: outcome.note || "Match abandoned" };

  const score = (side) => {
    const innings = state.innings.find((i) => i.battingSide === side);
    if (!innings) return { runs: 0, wickets: 0, balls: 0, allOut: false };
    return {
      runs: innings.runs,
      wickets: innings.wickets,
      balls: innings.legalBalls,
      allOut: innings.endReason === "all_out",
    };
  };

  const base = { home: score("home"), away: score("away"), note: "Scored live" };
  if (outcome.kind === "win") return { kind: "win", winner: String(config.teams[outcome.winner].id), ...base };
  return { kind: "tie", ...base };
}
