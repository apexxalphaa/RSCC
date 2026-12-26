import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CalendarDays, MapPin, Plus, Trophy, Users } from "lucide-react";
import { AppShell, MobileNav } from "../components/AppShell";
import TournamentForm from "../components/tournaments/TournamentForm";
import useAsync from "../hooks/useAsync";
import { teamsService, tournamentsService } from "../services/api";
import {
  EmptyState, FORMAT_LABEL, Notice, Panel, Pill, Skeleton, canManage, formatDate, primaryButton,
} from "../components/tournaments/shared";

const FILTERS = [["all", "All"], ["ongoing", "Ongoing"], ["upcoming", "Upcoming"], ["completed", "Completed"]];

function TournamentTile({ tournament }) {
  return (
    <Link to={`/tournaments/${tournament._id}`} className="group block focus-visible:outline-none">
      <Panel className="h-full transition group-hover:-translate-y-0.5 group-hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-rscc-blue">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-black text-slate-900">{tournament.name}</h2>
            <p className="mt-0.5 text-xs font-semibold text-slate-400">
              {FORMAT_LABEL[tournament.format]}{tournament.season ? ` · ${tournament.season}` : ""}
            </p>
          </div>
          <Pill tone={tournament.status}>{tournament.status}</Pill>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-3 text-sm text-slate-600">
          <div className="flex items-center gap-2"><Users size={15} className="text-slate-400" /><dt className="sr-only">Teams</dt><dd>{tournament.teams?.length || 0} teams</dd></div>
          <div className="flex items-center gap-2"><Trophy size={15} className="text-slate-400" /><dt className="sr-only">Overs</dt><dd>{tournament.overs} overs</dd></div>
          <div className="flex items-center gap-2"><CalendarDays size={15} className="text-slate-400" /><dt className="sr-only">Start</dt><dd>{formatDate(tournament.startDate)}</dd></div>
          {tournament.venue && <div className="flex items-center gap-2"><MapPin size={15} className="text-slate-400" /><dt className="sr-only">Venue</dt><dd className="truncate">{tournament.venue}</dd></div>}
        </dl>
        {tournament.champion && (
          <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-sm font-bold text-amber-800">🏆 {tournament.champion.name}</p>
        )}
      </Panel>
    </Link>
  );
}

export default function Tournaments() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState("all");
  const [creating, setCreating] = useState(false);
  const manage = canManage();

  const list = useAsync(() => tournamentsService.list().then((r) => r.data.tournaments), []);
  const teams = useAsync(() => (manage ? teamsService.list().then((r) => r.data.teams) : Promise.resolve([])), [manage]);

  const visible = useMemo(
    () => (list.data || []).filter((t) => filter === "all" || t.status === filter),
    [list.data, filter]
  );

  const newButton = manage && (
    <button onClick={() => setCreating(true)} className={primaryButton}><Plus size={16} />New tournament</button>
  );

  return (
    <>
      <AppShell title="Tournaments" eyebrow="Competitions">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Filter tournaments" className="flex gap-1 rounded-xl bg-slate-100 p-1">
            {FILTERS.map(([value, label]) => (
              <button key={value} role="tab" aria-selected={filter === value} onClick={() => setFilter(value)}
                className={`rounded-lg px-3 py-1.5 text-sm font-bold transition ${filter === value ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
                {label}
              </button>
            ))}
          </div>
          {newButton}
        </div>

        {list.loading && !list.data ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-44" />)}
          </div>
        ) : list.error ? (
          <Notice tone="red">{list.error}. <button className="font-bold underline" onClick={list.reload}>Try again</button></Notice>
        ) : visible.length === 0 ? (
          <EmptyState
            title={filter === "all" ? "No tournaments yet" : `No ${filter} tournaments`}
            action={filter === "all" ? newButton : undefined}
          >
            {manage
              ? "Create a tournament, add teams, then generate fixtures and track the points table."
              : "Tournaments will appear here once the academy schedules them."}
          </EmptyState>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((t) => <TournamentTile key={t._id} tournament={t} />)}
          </div>
        )}
      </AppShell>
      <MobileNav />

      {creating && (
        <TournamentForm
          teams={teams.data || []}
          onClose={() => setCreating(false)}
          onSaved={(tournament) => navigate(`/tournaments/${tournament._id}`)}
        />
      )}
    </>
  );
}
