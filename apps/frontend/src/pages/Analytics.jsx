import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AppShell, MobileNav } from "../components/AppShell";
import { OverBars, TrendLine, WormChart } from "../components/analytics/charts";
import useAsync from "../hooks/useAsync";
import { analyticsService, tournamentsService } from "../services/api";
import { EmptyState, Notice, Panel, Skeleton, canManage, formatDate, inputClass } from "../components/tournaments/shared";

const dash = (v, suffix = "") => (v === null || v === undefined ? "—" : `${v}${suffix}`);
const Stat = ({ label, value }) => (
  <div className="rounded-xl bg-slate-50 px-3 py-2.5">
    <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{label}</dt>
    <dd className="mt-0.5 text-lg font-black tabular-nums">{value}</dd>
  </div>
);
const Loading = () => <div className="space-y-4"><Skeleton className="h-56" /><Skeleton className="h-32" /></div>;

function MatchView({ id }) {
  const { loading, error, data } = useAsync(() => analyticsService.match(id).then((r) => r.data), [id]);
  if (loading) return <Loading />;
  if (error) return <Notice tone="red">{error}</Notice>;
  const side = (s) => data.match.teams[s]?.name || s;
  const label = (i) => `${side(i.battingSide)} (${i.runs}/${i.wickets})`;
  return (
    <div className="space-y-5">
      <Panel>
        <h3 className="mb-2 font-black">Run progression</h3>
        <WormChart totalOvers={data.match.overs} series={data.innings.map((i) => ({
          label: label(i), points: i.overs.map((o) => ({ over: o.over, runs: o.cumulativeRuns, wickets: o.wickets })),
        }))} />
      </Panel>
      {data.innings.map((i, n) => (
        <Panel key={i.no}>
          <h3 className="font-black">{side(i.battingSide)} innings · {i.runs}/{i.wickets} · RR {dash(i.runRate)}</h3>
          <div className="mt-3"><OverBars overs={i.overs} totalOvers={data.match.overs} color={n ? "#dc2626" : "#1d4ed8"} label={`${side(i.battingSide)} runs per over`} /></div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead className="border-y text-xs uppercase text-slate-400"><tr><th className="py-2">Phase</th><th className="text-right">Runs</th><th className="text-right">Wkts</th><th className="text-right">Run rate</th></tr></thead>
              <tbody>
                {[["early", "Early (first third)"], ["middle", "Middle"], ["late", "Late (last third)"]].map(([k, name]) => (
                  <tr key={k} className="border-b last:border-0"><td className="py-2 font-semibold">{name}</td><td className="text-right tabular-nums">{i.phases[k].runs}</td><td className="text-right tabular-nums">{i.phases[k].wickets}</td><td className="text-right tabular-nums">{dash(i.phases[k].runRate)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Dot balls" value={dash(i.scoring.dotBallPct, "%")} />
            <Stat label="Boundary runs" value={`${i.scoring.boundaryRuns} (${dash(i.scoring.boundaryPct, "%")})`} />
            <Stat label="Fours / sixes" value={`${i.scoring.fours} / ${i.scoring.sixes}`} />
            <Stat label="Extras" value={`${i.scoring.extras.total} (${dash(i.scoring.extrasPct, "%")})`} />
          </dl>
          <h4 className="mb-2 mt-5 text-sm font-black">Partnerships</h4>
          <ul className="space-y-1 text-sm">
            {i.partnerships.filter((p) => p.balls > 0 || p.runs > 0).map((p, k) => (
              <li key={k} className="flex justify-between gap-3 rounded-lg bg-slate-50 px-3 py-1.5"><span className="truncate">{p.names.join(" & ")}</span><b className="tabular-nums">{p.runs} ({p.balls})</b></li>
            ))}
          </ul>
        </Panel>
      ))}
    </div>
  );
}

function MatchesTab({ tournament }) {
  const list = useAsync(() => analyticsService.matches(tournament || undefined).then((r) => r.data.matches), [tournament]);
  const [id, setId] = useState("");
  useEffect(() => { if (list.data?.length && !list.data.some((m) => m.id === id)) setId(list.data[0].id); if (list.data && !list.data.length) setId(""); }, [list.data, id]);
  if (list.loading) return <Loading />;
  if (list.error) return <Notice tone="red">{list.error}</Notice>;
  if (!list.data.length) return <EmptyState title="No matches to analyse yet">Complete a match scored ball by ball and its charts appear here.</EmptyState>;
  return (
    <div className="space-y-5">
      <select aria-label="Choose a match" value={id} onChange={(e) => setId(e.target.value)} className={`${inputClass} max-w-md`}>
        {list.data.map((m) => <option key={m.id} value={m.id}>{m.home} v {m.away} · {formatDate(m.date)} · {m.scores.join(" / ")}</option>)}
      </select>
      {id && <MatchView id={id} />}
    </div>
  );
}

function TeamsTab({ tournament }) {
  const { loading, error, data } = useAsync(() => analyticsService.teams(tournament || undefined).then((r) => r.data), [tournament]);
  if (loading) return <Loading />;
  if (error) return <Notice tone="red">{error}</Notice>;
  if (!data.teams.length) return <EmptyState title="No team analytics yet">Team records are built from completed matches scored ball by ball.</EmptyState>;
  const tone = { W: "bg-emerald-100 text-emerald-700", L: "bg-red-100 text-red-700", T: "bg-slate-200 text-slate-700" };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {data.teams.map((t) => (
        <Panel key={t.team}>
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-black">{t.name}</h3>
            <span className="flex gap-1" aria-label={`Recent form: ${t.form.join(", ") || "none"}`}>{t.form.map((f, i) => <b key={i} className={`grid h-6 w-6 place-items-center rounded-md text-xs ${tone[f]}`}>{f}</b>)}</span>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Played" value={t.played} /><Stat label="W / L / T" value={`${t.won} / ${t.lost} / ${t.tied}`} />
            <Stat label="Win rate" value={dash(t.winPct, "%")} /><Stat label="Highest" value={dash(t.highest)} />
            <Stat label="Avg batting 1st" value={dash(t.battingFirstAvg)} /><Stat label="Avg chasing" value={dash(t.chasingAvg)} />
            <Stat label="RR for" value={dash(t.runRateFor)} /><Stat label="RR against" value={dash(t.runRateAgainst)} />
          </dl>
          {t.headToHead.length > 0 && (
            <table className="mt-4 w-full text-left text-sm">
              <caption className="mb-1 text-left text-xs font-bold uppercase text-slate-400">Head to head</caption>
              <tbody>{t.headToHead.map((h) => <tr key={h.opponent} className="border-t"><td className="py-1.5 font-semibold">{h.opponentName}</td><td className="text-right tabular-nums">P{h.played} · W{h.won} · L{h.lost}{h.tied ? ` · T${h.tied}` : ""}</td></tr>)}</tbody>
            </table>
          )}
        </Panel>
      ))}
    </div>
  );
}

function AttendanceTab() {
  const { loading, error, data } = useAsync(() => analyticsService.attendance().then((r) => r.data), []);
  if (loading) return <Loading />;
  if (error) return <Notice tone="red">{error}</Notice>;
  if (!data.sessions) return <EmptyState title="No attendance recorded yet">Mark attendance for a session and the trends appear here.</EmptyState>;
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Sessions" value={data.sessions} /><Stat label="Overall rate" value={dash(data.overall.rate, "%")} />
        <Stat label="Late arrivals" value={data.overall.late} /><Stat label={`Below ${data.threshold}%`} value={data.belowThreshold.length} />
      </dl>
      <Panel>
        <h3 className="mb-2 font-black">Attendance by month</h3>
        <TrendLine label="Monthly attendance rate" points={data.months.map((m) => ({ label: m.month, value: m.rate }))} />
        <p className="mt-1 text-xs text-slate-400">Present and late both count as attended.</p>
      </Panel>
      <Panel>
        <h3 className="mb-2 font-black">Players (lowest first)</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-sm">
            <thead className="border-y text-xs uppercase text-slate-400"><tr><th className="py-2">Player</th><th className="text-right">Sessions</th><th className="text-right">Absent</th><th className="text-right">Rate</th></tr></thead>
            <tbody>
              {data.players.map((p) => {
                const low = data.belowThreshold.includes(p.player);
                return (
                  <tr key={p.player} className="border-b last:border-0">
                    <td className="py-2 font-semibold"><Link to={`/players/${p.player}`} className="hover:text-rscc-blue">{p.name}</Link></td>
                    <td className="text-right tabular-nums">{p.total}</td><td className="text-right tabular-nums">{p.absent}</td>
                    <td className={`text-right font-bold tabular-nums ${low ? "text-red-600" : ""}`}>{dash(p.rate, "%")}{low ? " ⚠" : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

export default function Analytics() {
  const staff = canManage();
  const tabs = [["matches", "Match analysis"], ["teams", "Teams"], ...(staff ? [["attendance", "Attendance"]] : [])];
  const [tab, setTab] = useState("matches");
  const [tournament, setTournament] = useState("");
  const tournaments = useAsync(() => tournamentsService.list().then((r) => r.data.tournaments || []), []);
  return (
    <AppShell title="Analytics" eyebrow="Insights">
      <div className="space-y-5 pb-20 lg:pb-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Analytics views" className="flex gap-1 rounded-xl bg-slate-100 p-1">
            {tabs.map(([k, label]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={`rounded-lg px-3.5 py-2 text-sm font-bold ${tab === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>{label}</button>
            ))}
          </div>
          {tab !== "attendance" && (
            <select aria-label="Filter by tournament" value={tournament} onChange={(e) => setTournament(e.target.value)} className={`${inputClass} max-w-xs`}>
              <option value="">All matches</option>
              {(tournaments.data || []).map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
            </select>
          )}
        </div>
        {tab === "matches" && <MatchesTab tournament={tournament} />}
        {tab === "teams" && <TeamsTab tournament={tournament} />}
        {tab === "attendance" && staff && <AttendanceTab />}
        <p className="text-xs text-slate-400">All figures are calculated from the scoring logs and attendance records; nothing is estimated.</p>
      </div>
      <MobileNav />
    </AppShell>
  );
}
