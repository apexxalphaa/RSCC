import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AppShell, MobileNav } from "../components/AppShell";
import useAsync from "../hooks/useAsync";
import { statsService, tournamentsService } from "../services/api";
import { EmptyState, Notice, Panel, Skeleton, inputClass } from "../components/tournaments/shared";

const BOARDS = [
  ["runs", "Most runs", ""], ["wickets", "Most wickets", ""], ["strikeRate", "Best strike rate", "sr"],
  ["economy", "Best economy", "eco"], ["sixes", "Most sixes", ""], ["fielding", "Most dismissals (fielding)", ""],
];

function Board({ title, rows, note }) {
  return (
    <Panel>
      <h3 className="font-black">{title}</h3>
      {note && <p className="text-[11px] text-slate-400">{note}</p>}
      {!rows.length ? <p className="mt-3 text-sm text-slate-400">Nobody qualifies yet.</p> : (
        <ol className="mt-3 space-y-1.5">
          {rows.map((r, i) => (
            <li key={r.player} className="flex items-center gap-3 text-sm">
              <span className="w-5 text-xs font-black text-slate-300">{i + 1}</span>
              <Link to={`/statistics/players/${r.player}`} className="min-w-0 flex-1 truncate font-semibold hover:text-rscc-blue">{r.name}</Link>
              <b className="tabular-nums">{r.value}</b>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

const COLS = [
  ["name", "Player", (s) => s.name], ["matches", "M", (s) => s.matches],
  ["runs", "Runs", (s) => s.batting.runs], ["avg", "Avg", (s) => s.batting.average],
  ["sr", "SR", (s) => s.batting.strikeRate], ["hs", "HS", (s) => s.batting.highestText],
  ["wkts", "Wkts", (s) => s.bowling.wickets], ["eco", "Econ", (s) => s.bowling.economy],
  ["ct", "Ct", (s) => s.fielding.catches],
];
const sortValue = { hs: (s) => s.batting.highest?.runs ?? -1 };

export default function Statistics() {
  const [tournament, setTournament] = useState("");
  const [sort, setSort] = useState({ key: "runs", dir: "desc" });
  const tournaments = useAsync(() => tournamentsService.list().then((r) => r.data.tournaments || []), []);
  const stats = useAsync(() => statsService.players(tournament || undefined).then((r) => r.data), [tournament]);

  const rows = useMemo(() => {
    const col = COLS.find(([k]) => k === sort.key);
    const val = (s) => (sortValue[sort.key] ? sortValue[sort.key](s) : col[2](s));
    return [...(stats.data?.players || [])].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x === y) return a.name.localeCompare(b.name);
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      const cmp = typeof x === "string" ? x.localeCompare(y) : x - y;
      return sort.dir === "asc" ? cmp : -cmp;
    });
  }, [stats.data, sort]);

  const toggle = (key) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" ? "asc" : "desc" }));
  const q = stats.data?.leaderboards?.qualification;

  return (
    <AppShell title="Statistics" eyebrow="Player performance">
      <div className="space-y-6 pb-20 lg:pb-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-xl text-sm text-slate-500">
            Calculated from completed matches scored ball by ball. Matches with a hand-entered result have no ball data and are not counted.
          </p>
          <select aria-label="Filter by tournament" value={tournament} onChange={(e) => setTournament(e.target.value)} className={`${inputClass} max-w-xs`}>
            <option value="">All matches</option>
            {(tournaments.data || []).map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
          </select>
        </div>

        {stats.loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40" />)}</div>
        ) : stats.error ? <Notice tone="red">{stats.error}</Notice>
          : !stats.data.players.length ? (
            <EmptyState title="No statistics yet">Score a match ball by ball and complete it; player statistics will appear automatically.</EmptyState>
          ) : (
            <>
              <p className="text-xs font-semibold text-slate-400">{stats.data.matchesCounted} match{stats.data.matchesCounted === 1 ? "" : "es"} counted</p>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {BOARDS.map(([key, title, kind]) => (
                  <Board key={key} title={title} rows={stats.data.leaderboards[key]}
                    note={kind === "sr" ? `Min. ${q.strikeRateMinBalls} balls faced` : kind === "eco" ? `Min. ${q.economyMinBalls / 6} overs bowled` : ""} />
                ))}
              </div>
              <Panel>
                <h3 className="mb-3 font-black">All players</h3>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="border-y text-xs uppercase text-slate-400">
                      <tr>
                        {COLS.map(([key, label]) => (
                          <th key={key} scope="col" aria-sort={sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={`py-2 ${key === "name" ? "" : "text-right"}`}>
                            <button onClick={() => toggle(key)} className="font-bold uppercase hover:text-slate-700">{label}{sort.key === key ? (sort.dir === "asc" ? " ↑" : " ↓") : ""}</button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((s) => (
                        <tr key={s.player} className="border-b last:border-0">
                          <td className="py-2.5 font-semibold"><Link to={`/statistics/players/${s.player}`} className="hover:text-rscc-blue">{s.name}</Link></td>
                          {COLS.slice(1).map(([key, , get]) => <td key={key} className="text-right tabular-nums">{get(s) ?? "—"}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-xs text-slate-400">— means not enough data (for example, an average needs at least one dismissal). * not out.</p>
              </Panel>
            </>
          )}
      </div>
      <MobileNav />
    </AppShell>
  );
}
