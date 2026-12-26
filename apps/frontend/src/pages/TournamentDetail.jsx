import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, MapPin, Trophy } from "lucide-react";
import { AppShell, MobileNav } from "../components/AppShell";
import FixtureList, { MatchCard } from "../components/tournaments/FixtureList";
import KnockoutBracket from "../components/tournaments/KnockoutBracket";
import PointsTableView from "../components/tournaments/PointsTableView";
import ResultModal from "../components/tournaments/ResultModal";
import useAsync from "../hooks/useAsync";
import { tournamentsService } from "../services/api";
import {
  EmptyState, FORMAT_LABEL, LiveDot, Modal, Notice, Panel, Pill, Skeleton, canManage, formatDate, getRole,
  primaryButton, secondaryButton,
} from "../components/tournaments/shared";

const TABS = [
  ["overview", "Overview"], ["fixtures", "Fixtures"], ["points", "Points table"],
  ["knockouts", "Knockouts"], ["results", "Results"],
];

const errorText = (e, fallback) => e?.response?.data?.message || fallback;

function Stat({ label, value }) {
  return (
    <div className="rounded-2xl bg-slate-50 p-4">
      <p className="text-2xl font-black tabular-nums text-slate-900">{value}</p>
      <p className="mt-0.5 text-xs font-semibold text-slate-500">{label}</p>
    </div>
  );
}

export default function TournamentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const manage = canManage();

  const [tab, setTab] = useState("overview");
  const [recording, setRecording] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const { loading, error, data, reload } = useAsync(() => tournamentsService.get(id).then((r) => r.data), [id]);

  const run = async (action, fallback) => {
    setBusy(true);
    setActionError("");
    try {
      await action();
      reload();
    } catch (e) {
      setActionError(errorText(e, fallback));
    } finally {
      setBusy(false);
    }
  };

  const content = (() => {
    if (loading && !data) {
      return <div className="space-y-4"><Skeleton className="h-40" /><Skeleton className="h-64" /></div>;
    }
    if (error || !data) {
      return <Notice tone="red">{error || "Tournament not found"}. <Link to="/tournaments" className="font-bold underline">Back to tournaments</Link></Notice>;
    }

    const { tournament, fixtures, knockouts, pointsTable, qualifierCount } = data;
    const all = [...fixtures, ...knockouts];
    const completed = all.filter((m) => m.status === "Completed" && m.result?.kind);
    const live = all.filter((m) => m.status === "Live");
    const upcoming = all.filter((m) => m.status !== "Completed" && m.status !== "Live" && m.teams?.home && m.teams?.away).slice(0, 4);
    const hasLeague = tournament.format !== "knockout";
    const leagueDone = fixtures.length > 0 && fixtures.every((m) => m.status === "Completed" && m.result?.kind);
    const progress = all.length ? Math.round((completed.length / all.length) * 100) : 0;
    const canGenerateFixtures = manage && tournament.format !== "knockout" && fixtures.length === 0;
    const canGenerateKnockouts = manage && tournament.format !== "round_robin" && knockouts.length === 0
      && (tournament.format === "knockout" || leagueDone);

    const fixtureAction = canGenerateFixtures && (
      <button disabled={busy} className={primaryButton}
        onClick={() => run(() => tournamentsService.generateFixtures(id), "Could not generate fixtures")}>
        {busy ? "Generating…" : "Generate fixtures"}
      </button>
    );
    const knockoutAction = canGenerateKnockouts && (
      <button disabled={busy} className={primaryButton}
        onClick={() => run(() => tournamentsService.generateKnockouts(id), "Could not generate the bracket")}>
        {busy ? "Generating…" : "Generate knockout bracket"}
      </button>
    );

    const knockoutHint = tournament.format === "round_robin"
      ? "This tournament is league-only, so it has no knockout stage."
      : tournament.format === "knockout"
        ? "Generate the bracket to create the first round."
        : `The top ${qualifierCount} teams are seeded in once every league match has a result.`;

    return (
      <div className="space-y-5">
        <Link to="/tournaments" className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-slate-900">
          <ArrowLeft size={15} />All tournaments
        </Link>

        <Panel className="bg-gradient-to-br from-slate-900 to-rscc-blue-dark text-white">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Pill tone={tournament.status}>{tournament.status}</Pill>
                {live.length > 0 && <LiveDot />}
              </div>
              <h1 className="text-2xl font-black sm:text-3xl">{tournament.name}</h1>
              <p className="mt-1 text-sm text-blue-100">
                {FORMAT_LABEL[tournament.format]}{tournament.season ? ` · ${tournament.season}` : ""} · {tournament.overs} overs
              </p>
              <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-blue-100">
                <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} />{formatDate(tournament.startDate)}{tournament.endDate ? ` – ${formatDate(tournament.endDate)}` : ""}</span>
                {tournament.venue && <span className="inline-flex items-center gap-1.5"><MapPin size={14} />{tournament.venue}</span>}
              </p>
            </div>
            {tournament.champion && (
              <div className="rounded-2xl bg-white/10 px-4 py-3 text-center backdrop-blur">
                <Trophy className="mx-auto text-amber-300" size={22} />
                <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-blue-100">Champions</p>
                <p className="font-black">{tournament.champion.name}</p>
              </div>
            )}
          </div>
        </Panel>

        {actionError && <Notice tone="red">{actionError}</Notice>}

        <div role="tablist" aria-label="Tournament sections" className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
          {TABS.map(([value, label]) => (
            <button key={value} role="tab" aria-selected={tab === value} onClick={() => setTab(value)}
              className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-bold transition ${tab === value ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
              {label}
            </button>
          ))}
        </div>

        {tab === "overview" && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label="Teams" value={tournament.teams.length} />
              <Stat label="Matches" value={all.length} />
              <Stat label="Completed" value={completed.length} />
              <Stat label="Live now" value={live.length} />
            </div>

            <Panel>
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="font-bold">Progress</span><span className="tabular-nums text-slate-500">{progress}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Tournament progress">
                <div className="h-full rounded-full bg-rscc-blue transition-all duration-700" style={{ width: `${progress}%` }} />
              </div>
              {(fixtureAction || knockoutAction) && <div className="mt-4 flex flex-wrap gap-3">{fixtureAction}{knockoutAction}</div>}
              {fixtures.length === 0 && tournament.format !== "knockout" && !manage && (
                <p className="mt-3 text-sm text-slate-500">Fixtures have not been published yet.</p>
              )}
            </Panel>

            {live.length > 0 && (
              <section aria-label="Live matches" className="space-y-3">
                <h2 className="text-sm font-black">Live now</h2>
                <div className="grid gap-3 lg:grid-cols-2">{live.map((m) => <MatchCard key={m._id} match={m} />)}</div>
              </section>
            )}

            <section aria-label="Upcoming matches" className="space-y-3">
              <h2 className="text-sm font-black">Up next</h2>
              {upcoming.length ? (
                <div className="grid gap-3 lg:grid-cols-2">
                  {upcoming.map((m) => <MatchCard key={m._id} match={m} canRecord={manage} onRecord={setRecording} />)}
                </div>
              ) : <Notice>No scheduled matches right now.</Notice>}
            </section>

            <Panel>
              <h2 className="mb-3 text-sm font-black">Teams</h2>
              <div className="flex flex-wrap gap-2">
                {tournament.teams.map((t) => <span key={t._id} className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-700">{t.name}</span>)}
              </div>
              {tournament.description && <p className="mt-4 text-sm text-slate-500">{tournament.description}</p>}
            </Panel>

            {getRole() === "admin" && (
              <div className="flex justify-end">
                <button onClick={() => setConfirmDelete(true)} className="text-sm font-bold text-red-600 hover:underline">Delete tournament</button>
              </div>
            )}
          </div>
        )}

        {tab === "fixtures" && (
          <FixtureList
            matches={fixtures}
            canRecord={manage}
            onRecord={setRecording}
            emptyTitle="No fixtures yet"
            emptyText={tournament.format === "knockout" ? "This is a pure knockout, so there are no league fixtures." : "Generate a round-robin schedule from the selected teams."}
            action={fixtureAction}
          />
        )}

        {tab === "points" && (
          hasLeague
            ? <PointsTableView rows={pointsTable} qualifiers={tournament.format === "league_knockout" ? qualifierCount : 0} showQualification={tournament.format === "league_knockout"} />
            : <EmptyState title="No points table">A pure knockout tournament has no league standings.</EmptyState>
        )}

        {tab === "knockouts" && (
          <KnockoutBracket matches={knockouts} champion={tournament.champion} canRecord={manage} onRecord={setRecording}
            emptyText={knockoutHint} action={knockoutAction} />
        )}

        {tab === "results" && (
          <FixtureList
            matches={[...completed].sort((a, b) => new Date(b.result.recordedAt || 0) - new Date(a.result.recordedAt || 0))}
            canRecord={manage}
            onRecord={setRecording}
            emptyTitle="No results yet"
            emptyText="Completed matches and their scores will be listed here."
          />
        )}
      </div>
    );
  })();

  return (
    <>
      <AppShell title="Tournament" eyebrow="Competitions">{content}</AppShell>
      <MobileNav />

      {recording && (
        <ResultModal
          tournamentId={id}
          match={recording}
          onClose={() => setRecording(null)}
          onSaved={() => { setRecording(null); reload(); }}
        />
      )}

      {confirmDelete && (
        <Modal title="Delete tournament?" onClose={() => setConfirmDelete(false)}>
          <p className="text-sm text-slate-600">
            This permanently removes the tournament, all of its fixtures and every recorded result. This cannot be undone.
          </p>
          <div className="mt-5 flex justify-end gap-3">
            <button className={secondaryButton} onClick={() => setConfirmDelete(false)}>Cancel</button>
            <button disabled={busy} className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50"
              onClick={async () => {
                setBusy(true);
                try { await tournamentsService.remove(id); navigate("/tournaments"); }
                catch (e) { setConfirmDelete(false); setActionError(errorText(e, "Could not delete the tournament")); setBusy(false); }
              }}>
              Delete permanently
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
