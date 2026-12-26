import { Trophy } from "lucide-react";
import { EmptyState, LiveDot, Panel, STAGE_LABEL } from "./shared";
import { MatchActions } from "./FixtureList";

const ORDER = ["quarterfinal", "semifinal", "final"];

function Slot({ match, canRecord, onRecord }) {
  const done = match.status === "Completed" && match.result?.kind;
  const winnerId = String(match.result?.winner?._id || match.result?.winner || "");
  const ready = match.teams?.home && match.teams?.away;

  const line = (side) => {
    const team = match.teams?.[side];
    const won = done && winnerId === String(team?._id);
    const score = match.result?.[side];
    return (
      <div className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm ${won ? "bg-emerald-50 font-black text-emerald-800" : "bg-slate-50 font-semibold text-slate-700"}`}>
        <span className="truncate">{team?.name || "To be decided"}</span>
        {score && <span className="tabular-nums text-xs">{score.runs}/{score.wickets}</span>}
      </div>
    );
  };

  return (
    <div className="w-64 shrink-0 space-y-1.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
      {line("home")}
      {line("away")}
      <div className="flex items-center justify-between pt-1">
        {match.status === "Live" ? <LiveDot /> : <span className="text-[11px] font-semibold text-slate-400">{done ? "Completed" : match.status === "Completed" ? "Tie-break needed" : ready ? "Scheduled" : "Awaiting teams"}</span>}
        <MatchActions match={match} canRecord={canRecord} onRecord={onRecord} compact />
      </div>
    </div>
  );
}

export default function KnockoutBracket({ matches, champion, canRecord, onRecord, emptyText, action }) {
  if (!matches.length) {
    return <EmptyState title="Knockout stage not started" action={action}>{emptyText}</EmptyState>;
  }
  const stages = ORDER.filter((stage) => matches.some((m) => m.stage === stage));

  return (
    <div className="space-y-4">
      {champion && (
        <Panel className="flex items-center gap-3 border-amber-200 bg-amber-50">
          <Trophy className="text-amber-600" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-amber-700">Champions</p>
            <p className="text-lg font-black text-slate-900">{champion.name}</p>
          </div>
        </Panel>
      )}
      <div className="overflow-x-auto pb-2">
        <div className="flex min-w-max items-stretch gap-8">
          {stages.map((stage) => (
            <div key={stage} className="flex flex-col">
              <h3 className="mb-3 text-xs font-extrabold uppercase tracking-[.16em] text-slate-400">{STAGE_LABEL[stage]}</h3>
              <div className="flex flex-1 flex-col justify-around gap-4">
                {matches
                  .filter((m) => m.stage === stage)
                  .sort((a, b) => a.bracketPosition - b.bracketPosition)
                  .map((match) => <Slot key={match._id} match={match} canRecord={canRecord} onRecord={onRecord} />)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
