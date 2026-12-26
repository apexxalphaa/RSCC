import { useCallback, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, CloudOff, Check, RefreshCw } from "lucide-react";
import { AppShell, MobileNav } from "../components/AppShell";
import Scoreboard from "../components/scoring/Scoreboard";
import Scorecard from "../components/scoring/Scorecard";
import ScoringPad from "../components/scoring/ScoringPad";
import SetupPanel from "../components/scoring/SetupPanel";
import PlayerPicker from "../components/scoring/PlayerPicker";
import WicketModal from "../components/scoring/WicketModal";
import { describeEvent, nameOf, sideName } from "../components/scoring/format";
import useLiveScoring from "../hooks/useLiveScoring";
import { activeEvents } from "../utils/cricketEngine";
import {
  Modal, Notice, Panel, Skeleton, inputClass, primaryButton, secondaryButton,
} from "../components/tournaments/shared";

function SyncChip({ sync, pending, onRetry }) {
  if (sync === "failed") {
    return (
      <button onClick={onRetry} className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700">
        <CloudOff size={13} />{pending} held · Retry
      </button>
    );
  }
  if (sync === "sending") {
    return <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-700"><RefreshCw size={13} className="motion-safe:animate-spin" />Saving…</span>;
  }
  return <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700"><Check size={13} />Saved</span>;
}

function InningsStart({ view, engine, onStart }) {
  const { players, config } = view;
  const index = engine.innings.length;
  const batting = index === 0 ? config.battingFirst : config.battingFirst === "home" ? "away" : "home";
  const bowling = batting === "home" ? "away" : "home";
  const [striker, setStriker] = useState("");
  const [nonStriker, setNonStriker] = useState("");
  const [bowler, setBowler] = useState("");
  const [error, setError] = useState("");

  const select = (label, value, set, ids, exclude = []) => (
    <label className="block text-sm font-bold text-slate-700">{label}
      <select value={value} onChange={(e) => set(e.target.value)} className={`${inputClass} mt-1.5 font-normal`}>
        <option value="">Select…</option>
        {ids.filter((id) => !exclude.includes(id)).map((id) => <option key={id} value={id}>{nameOf(players, id)}</option>)}
      </select>
    </label>
  );

  return (
    <Panel>
      <h2 className="text-lg font-black">Start innings {index + 1}</h2>
      <p className="mt-1 text-sm text-slate-500">
        {sideName(view.match, batting)} bat{index === 1 ? ` · target ${engine.innings[0].runs + 1}` : ""}. Choose the openers and the opening bowler.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        {select("Striker", striker, setStriker, config.teams[batting].players, [nonStriker])}
        {select("Non-striker", nonStriker, setNonStriker, config.teams[batting].players, [striker])}
        {select("Opening bowler", bowler, setBowler, config.teams[bowling].players)}
      </div>
      {error && <div className="mt-4"><Notice tone="red">{error}</Notice></div>}
      <div className="mt-5 flex justify-end">
        <button disabled={!striker || !nonStriker || !bowler} className={primaryButton}
          onClick={() => { const r = onStart({ striker, nonStriker, bowler }); if (!r.ok) setError(r.error); }}>
          Start innings
        </button>
      </div>
    </Panel>
  );
}

export default function LiveScoring() {
  const { id } = useParams();
  const game = useLiveScoring(id);
  const { view, engine, summary, loading, error } = game;

  const [tab, setTab] = useState("score");
  const [mode, setMode] = useState(null);
  const [wicketOpen, setWicketOpen] = useState(false);
  const [confirm, setConfirm] = useState(null); // "undo" | "end" | "abandon"
  const [message, setMessage] = useState("");

  const submit = useCallback((type, payload) => {
    const result = game.send(type, payload);
    setMessage(result.ok ? "" : result.error);
    return result;
  }, [game]);

  const inn = engine?.innings[engine.innings.length - 1];
  const awaiting = engine?.awaiting || [];
  const canScore = Boolean(engine) && engine.status === "in_progress" && !awaiting.length && !inn?.completed;
  const active = engine ? activeEvents(game.events) : [];
  const lastEvent = active[active.length - 1];

  const onRuns = useCallback((n) => {
    if (!canScore) return;
    const payload = mode === "wide" ? { extra: "wide", extraRuns: n }
      : mode === "noball" ? { extra: "noball", runs: n }
        : mode === "bye" || mode === "legbye" ? { extra: mode, extraRuns: n }
          : { runs: n };
    if (submit("ball", payload).ok) setMode(null);
  }, [canScore, mode, submit]);

  const onWicket = useCallback(() => { if (canScore) setWicketOpen(true); }, [canScore]);
  const onUndo = useCallback(() => setConfirm("undo"), []);

  const body = (() => {
    if (loading && !view) return <div className="space-y-4"><Skeleton className="h-48" /><Skeleton className="h-64" /></div>;
    if (error || !view) return <Notice tone="red">{error || "Match not found"}. <Link to="/matches" className="font-bold underline">Back to matches</Link></Notice>;

    const { match, players, config } = view;
    if (!config) return <SetupPanel view={view} onSave={game.saveSetup} onAddPlayers={game.addPlayers} />;
    if (game.replayError) return <Notice tone="red">The saved scoring log could not be replayed: {game.replayError}. Reload the page; if it persists, contact an administrator.</Notice>;

    const finished = engine.status === "completed";
    const battingXI = inn ? config.teams[inn.battingSide].players : [];
    const bowlingXI = inn ? config.teams[inn.bowlingSide].players : [];

    return (
      <div className="space-y-5">
        <div role="tablist" aria-label="Scoring views" className="flex gap-1 rounded-xl bg-slate-100 p-1">
          {[["score", "Score"], ["card", "Scorecard"]].map(([value, label]) => (
            <button key={value} role="tab" aria-selected={tab === value} onClick={() => setTab(value)}
              className={`flex-1 rounded-lg px-3.5 py-2 text-sm font-bold ${tab === value ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>{label}</button>
          ))}
        </div>

        {message && <Notice tone="red">{message}</Notice>}
        {game.stale && <Notice tone="amber">Offline: showing the last copy saved on this device{game.savedAt ? ` (${new Date(game.savedAt).toLocaleTimeString()})` : ""}. Keep scoring; entries are stored here and sent automatically when you are back online.</Notice>}
        {game.notice && <Notice tone="red">{game.notice}</Notice>}
        {game.held.length > 0 && (
          <Notice tone="red">
            {game.held.length} entr{game.held.length === 1 ? "y was" : "ies were"} refused: {game.held[0].lastError}
            <span className="ml-3 inline-flex gap-2">
              <button onClick={game.retry} className="font-bold underline">Retry</button>
              <button onClick={() => { if (window.confirm("Discard the held entries? They will be permanently removed from this device.")) game.discardHeld(); }} className="font-bold underline">Discard…</button>
            </span>
          </Notice>
        )}

        {tab === "card" ? <Scorecard view={view} engine={engine} /> : (
          <>
            <Scoreboard view={view} engine={engine} summary={summary} live />
            {awaiting.includes("innings_start") && <InningsStart view={view} engine={engine} onStart={(p) => submit("innings_start", p)} />}
            {!finished && !awaiting.includes("innings_start") && (
              <>
                <ScoringPad
                  disabled={!canScore}
                  mode={mode}
                  setMode={setMode}
                  freeHit={Boolean(inn?.freeHit)}
                  onRuns={onRuns}
                  onWicket={onWicket}
                  onUndo={onUndo}
                  canUndo={active.length > 0}
                />
                <div className="flex flex-wrap justify-end gap-3">
                  {inn && !inn.completed && <button className={secondaryButton} onClick={() => setConfirm("end")}>Declare / close innings</button>}
                  <button className="text-sm font-bold text-red-600 hover:underline" onClick={() => setConfirm("abandon")}>Abandon match</button>
                </div>
              </>
            )}
            {finished && match.tournament && engine.result?.kind === "tie" && match.stage !== "league" && (
              <Notice>
                The scores are level. A knockout needs a winner, so <Link to={`/tournaments/${match.tournament}`} className="font-bold underline">record the tie-break winner on the tournament page</Link>.
              </Notice>
            )}
            {finished && match.tournament && engine.result && !(engine.result.kind === "tie" && match.stage !== "league") && (
              <Notice>This result has been added to the <Link to={`/tournaments/${match.tournament}`} className="font-bold underline">tournament</Link> automatically.</Notice>
            )}
            {finished && lastEvent && <Notice>This match is complete. Use Undo only to correct the final ball.
              <button onClick={onUndo} className="ml-2 font-bold underline">Undo last</button></Notice>}
          </>
        )}

        {awaiting.includes("batter") && inn && (
          <PlayerPicker
            title="Next batter"
            hint="A wicket has fallen. Who comes in?"
            options={battingXI.filter((p) => !inn.batters[p])}
            players={players}
            onPick={(batter) => submit("new_batter", { batter })}
          />
        )}
        {awaiting.includes("bowler") && !awaiting.includes("batter") && inn && (
          <PlayerPicker
            title="Next bowler"
            hint="The over is complete. Choose who bowls the next one."
            options={bowlingXI}
            players={players}
            disabledNote={{ [inn.lastOverBowler]: "Bowled the last over" }}
            onPick={(bowler) => submit("bowler_change", { bowler })}
          />
        )}

        {wicketOpen && inn && (
          <WicketModal
            extra={mode === "wide" || mode === "noball" ? mode : null}
            freeHit={inn.freeHit}
            striker={inn.striker}
            nonStriker={inn.nonStriker}
            fieldingXI={bowlingXI}
            players={players}
            onClose={() => setWicketOpen(false)}
            onSubmit={({ wicket, runs }) => {
              // "runs" is the runs completed before a run out; where it lands depends on the delivery.
              const payload = mode === "wide" ? { wicket, extra: "wide", extraRuns: runs }
                : mode === "noball" ? { wicket, extra: "noball", runs }
                  : mode === "bye" || mode === "legbye" ? { wicket, extra: mode, extraRuns: Math.max(runs, 1) }
                    : { wicket, runs };
              const result = submit("ball", payload);
              if (result.ok) { setWicketOpen(false); setMode(null); }
              return result;
            }}
          />
        )}

        {confirm === "undo" && (
          <Modal title="Undo last entry?" onClose={() => setConfirm(null)}>
            <p className="text-sm text-slate-600">
              This removes: <b>{lastEvent ? describeEvent(players, lastEvent) : "nothing"}</b>. The correction is recorded in the match log.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button className={secondaryButton} onClick={() => setConfirm(null)}>Keep it</button>
              <button className={primaryButton} onClick={() => { submit("undo"); setConfirm(null); }}>Undo</button>
            </div>
          </Modal>
        )}
        {confirm === "end" && (
          <Modal title="Close this innings?" onClose={() => setConfirm(null)}>
            <p className="text-sm text-slate-600">The innings ends at {inn?.runs}/{inn?.wickets}. Use this for a declaration or when time runs out.</p>
            <div className="mt-5 flex justify-end gap-3">
              <button className={secondaryButton} onClick={() => setConfirm(null)}>Cancel</button>
              <button className={primaryButton} onClick={() => { submit("end_innings", { reason: "declared" }); setConfirm(null); }}>Close innings</button>
            </div>
          </Modal>
        )}
        {confirm === "abandon" && (
          <Modal title="Abandon the match?" onClose={() => setConfirm(null)}>
            <p className="text-sm text-slate-600">The match ends with no result (rain, bad light and so on). The scoring so far is kept.</p>
            <div className="mt-5 flex justify-end gap-3">
              <button className={secondaryButton} onClick={() => setConfirm(null)}>Cancel</button>
              <button className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700" onClick={() => { submit("abandon", { note: "Abandoned" }); setConfirm(null); }}>Abandon match</button>
            </div>
          </Modal>
        )}
      </div>
    );
  })();

  return (
    <>
      <AppShell title="Live scoring" eyebrow={view ? `${view.match.teams.home.name} vs ${view.match.teams.away.name}` : "Match"}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <Link to={`/matches/${id}`} className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-slate-900">
            <ArrowLeft size={15} />Match page
          </Link>
          {view?.config && <SyncChip sync={game.sync} pending={game.held.length} onRetry={game.retry} />}
        </div>
        {body}
      </AppShell>
      <MobileNav />
    </>
  );
}
