import { Link } from "react-router-dom";
import { CalendarDays, MapPin } from "lucide-react";
import { EmptyState, LiveDot, Panel, Pill, STAGE_LABEL, ballsToOvers, formatDate, secondaryButton, teamName } from "./shared";

export function ScoreLine({ match, side }) {
  const score = match.result?.[side];
  if (!score) return null;
  return (
    <span className="tabular-nums text-slate-500">
      {score.runs}/{score.wickets} <span className="text-xs">({ballsToOvers(score.balls)})</span>
    </span>
  );
}

export function resultSummary(match) {
  const r = match.result;
  if (!r?.kind) return "";
  if (r.kind === "no_result") return "No result";
  const winner = r.winner?.name || r.winner?.shortName;
  if (r.kind === "tie") return winner ? `Tied · ${winner} won (${r.tieBreak || "tie-break"})` : "Match tied";
  return `${winner || "Winner"} won`;
}

// What a coach can do with a tournament match: score it live, record a result by hand,
// or (for a tied scored knockout) pick the tie-break winner. A scored match's result is
// owned by the scorer, so it cannot be hand-edited.
export function MatchActions({ match, canRecord, onRecord, compact }) {
  const ready = match.teams?.home && match.teams?.away;
  const done = match.status === "Completed" && match.result?.kind;
  const size = compact ? "!px-2.5 !py-1 !text-xs" : "!px-3 !py-1.5 !text-xs";
  const tieBreakPending = match.scored && match.status === "Completed" && !match.result?.kind && match.stage !== "league";
  const canScore = canRecord && ready && ["Draft", "Ready", "Live"].includes(match.status);

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Link to={`/matches/${match._id}`} className="text-xs font-bold text-rscc-blue hover:underline">
        {match.status === "Live" ? "Follow live" : "Details"}
      </Link>
      {canScore && (
        <Link to={`/matches/${match._id}/score`} className={`${secondaryButton} ${size}`}>
          {match.status === "Live" ? "Open scorer" : "Score live"}
        </Link>
      )}
      {canRecord && ready && match.status !== "Live" && !match.scored && (
        <button onClick={() => onRecord(match)} className={`${secondaryButton} ${size}`}>
          {done ? "Edit result" : "Record result"}
        </button>
      )}
      {canRecord && tieBreakPending && (
        <button onClick={() => onRecord(match)} className={`${secondaryButton} ${size}`}>Set tie-break winner</button>
      )}
    </span>
  );
}

export function MatchCard({ match, canRecord, onRecord }) {
  const done = match.status === "Completed" && match.result?.kind;
  const ready = match.teams?.home && match.teams?.away;
  const winnerId = match.result?.winner?._id || match.result?.winner;

  const row = (side) => {
    const team = match.teams?.[side];
    const won = done && winnerId && String(winnerId) === String(team?._id);
    return (
      <div className="flex items-center justify-between gap-3">
        <span className={`truncate text-sm ${won ? "font-black text-slate-900" : "font-semibold text-slate-700"}`}>
          {team?.name || "To be decided"}
        </span>
        {done && <ScoreLine match={match} side={side} />}
      </div>
    );
  };

  return (
    <Panel className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone="info">{STAGE_LABEL[match.stage] || "Match"}</Pill>
        {match.stage === "league" && match.round && <span className="text-xs font-semibold text-slate-400">Round {match.round}</span>}
        {match.status === "Live" && <LiveDot />}
        {done && <Pill tone="completed">{resultSummary(match)}</Pill>}
      </div>
      <div className="space-y-1.5">{row("home")}{row("away")}</div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span className="inline-flex items-center gap-3">
          <span className="inline-flex items-center gap-1"><CalendarDays size={13} />{formatDate(match.details?.matchDate)}</span>
          {match.details?.ground && <span className="inline-flex items-center gap-1"><MapPin size={13} />{match.details.ground}</span>}
        </span>
        <MatchActions match={match} canRecord={canRecord} onRecord={onRecord} />
      </div>
    </Panel>
  );
}

export default function FixtureList({ matches, canRecord, onRecord, emptyTitle, emptyText, action }) {
  if (!matches.length) return <EmptyState title={emptyTitle} action={action}>{emptyText}</EmptyState>;

  const rounds = [...new Set(matches.map((m) => m.round ?? 0))].sort((a, b) => a - b);
  return (
    <div className="space-y-6">
      {rounds.map((round) => (
        <section key={round} aria-label={round ? `Round ${round}` : "Fixtures"}>
          {round > 0 && <h3 className="mb-3 text-xs font-extrabold uppercase tracking-[.16em] text-slate-400">Round {round}</h3>}
          <div className="grid gap-3 lg:grid-cols-2">
            {matches.filter((m) => (m.round ?? 0) === round).map((match) => (
              <MatchCard key={match._id} match={match} canRecord={canRecord} onRecord={onRecord} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
