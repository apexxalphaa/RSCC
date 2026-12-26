import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, MapPin } from "lucide-react";
import { AppShell, MobileNav } from "../components/AppShell";
import Scoreboard from "../components/scoring/Scoreboard";
import Scorecard from "../components/scoring/Scorecard";
import useLiveScoring from "../hooks/useLiveScoring";
import {
  EmptyState, Notice, Panel, Pill, Skeleton, canManage, formatDate, primaryButton,
} from "../components/tournaments/shared";

// Read-only match page for everyone. Refreshes by itself while the match is live.
export default function MatchCentre() {
  const { id } = useParams();
  const { view, engine, summary, loading, error } = useLiveScoring(id, { poll: true });
  const [tab, setTab] = useState("live");
  const manage = canManage();

  const body = (() => {
    if (loading && !view) return <div className="space-y-4"><Skeleton className="h-40" /><Skeleton className="h-56" /></div>;
    if (error || !view) return <Notice tone="red">{error || "Match not found"}. <Link to="/matches" className="font-bold underline">Back to matches</Link></Notice>;

    const { match } = view;
    const scoreable = ["Draft", "Ready", "Live"].includes(match.status);

    return (
      <div className="space-y-5">
        <Panel>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="mb-2 flex flex-wrap gap-2">
                <Pill tone={match.status === "Live" ? "live" : match.status === "Completed" ? "completed" : "upcoming"}>{match.status}</Pill>
                <Pill tone="info">{match.matchType}</Pill>
                {match.tournament && <Link to={`/tournaments/${match.tournament}`} className="text-xs font-bold text-rscc-blue hover:underline">View tournament</Link>}
              </div>
              <h1 className="text-2xl font-black">{match.teams.home.name} <span className="text-slate-400">vs</span> {match.teams.away.name}</h1>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
                <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} />{formatDate(match.matchDate)}</span>
                {match.ground && <span className="inline-flex items-center gap-1.5"><MapPin size={14} />{match.ground}</span>}
                <span>{match.overs} overs</span>
              </p>
            </div>
            {manage && scoreable && (
              <Link to={`/matches/${id}/score`} className={primaryButton}>
                {view.config ? (match.status === "Live" ? "Open scorer" : "Start scoring") : "Set up scoring"}
              </Link>
            )}
          </div>
          {view.match.toss && view.config && (
            <p className="mt-3 text-sm text-slate-500">
              {view.match.toss.winner === match.teams.home._id ? match.teams.home.name : match.teams.away.name} won the toss and chose to {view.match.toss.decision}.
            </p>
          )}
        </Panel>

        {!engine ? (
          <EmptyState title={view.config ? "Scoring has not started" : "Scoring is not set up yet"}>
            {view.config ? "Live scores will appear here as soon as the first innings begins." : "The toss and playing XI have not been entered yet."}
          </EmptyState>
        ) : (
          <>
            <div role="tablist" aria-label="Match views" className="flex gap-1 rounded-xl bg-slate-100 p-1">
              {[["live", "Live"], ["card", "Scorecard"]].map(([value, label]) => (
                <button key={value} role="tab" aria-selected={tab === value} onClick={() => setTab(value)}
                  className={`flex-1 rounded-lg px-3.5 py-2 text-sm font-bold ${tab === value ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>{label}</button>
              ))}
            </div>
            {tab === "live" ? <Scoreboard view={view} engine={engine} summary={summary} live /> : <Scorecard view={view} engine={engine} />}
          </>
        )}
      </div>
    );
  })();

  return (
    <>
      <AppShell title="Match" eyebrow="Match centre">
        <Link to="/matches" className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-slate-900">
          <ArrowLeft size={15} />All matches
        </Link>
        {body}
      </AppShell>
      <MobileNav />
    </>
  );
}
