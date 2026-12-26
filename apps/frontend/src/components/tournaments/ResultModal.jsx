import { useState } from "react";
import { tournamentsService } from "../../services/api";
import { Modal, Notice, ballsToOvers, inputClass, parseOvers, primaryButton, secondaryButton } from "./shared";

const initialSide = (score) => ({
  runs: score?.runs ?? "",
  wickets: score?.wickets ?? "",
  overs: score ? ballsToOvers(score.balls) : "",
});

function ScoreInputs({ label, value, onChange, maxOvers }) {
  const set = (key, v) => onChange({ ...value, [key]: v });
  return (
    <fieldset className="rounded-2xl border border-slate-200 p-3">
      <legend className="px-1 text-sm font-black">{label}</legend>
      <div className="grid grid-cols-3 gap-2">
        <label className="text-xs font-bold text-slate-500">Runs
          <input required type="number" min="0" inputMode="numeric" value={value.runs} onChange={(e) => set("runs", e.target.value)} className={`${inputClass} mt-1`} />
        </label>
        <label className="text-xs font-bold text-slate-500">Wickets
          <input required type="number" min="0" max="10" inputMode="numeric" value={value.wickets} onChange={(e) => set("wickets", e.target.value)} className={`${inputClass} mt-1`} />
        </label>
        <label className="text-xs font-bold text-slate-500">Overs
          <input required inputMode="decimal" placeholder={`${maxOvers}.0`} value={value.overs} onChange={(e) => set("overs", e.target.value)} className={`${inputClass} mt-1`} />
        </label>
      </div>
    </fieldset>
  );
}

export default function ResultModal({ tournamentId, match, onClose, onSaved }) {
  const existing = match.result?.kind ? match.result : null;
  const knockout = match.stage !== "league";
  const overs = match.details?.overs || 20;

  const [kind, setKind] = useState(existing?.kind || "win");
  const [home, setHome] = useState(initialSide(existing?.home));
  const [away, setAway] = useState(initialSide(existing?.away));
  const [winner, setWinner] = useState(String(existing?.winner?._id || existing?.winner || ""));
  const [note, setNote] = useState(existing?.note || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const toSide = (side) => ({ runs: Number(side.runs), wickets: Number(side.wickets), balls: parseOvers(side.overs) });

  // A scored match already has its scores; only the tie-break winner is missing.
  const tieBreakOnly = Boolean(match.scored);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (tieBreakOnly) {
      if (!winner) return setError("Choose who won the tie-break.");
      setSaving(true);
      try {
        await tournamentsService.recordResult(tournamentId, match._id, { kind: "tie", winner, tieBreak: "Super over", note });
        onSaved();
      } catch (e) {
        setError(e?.response?.data?.message || "Could not save the result");
        setSaving(false);
      }
      return undefined;
    }
    const payload = { kind, note };

    if (kind !== "no_result") {
      if (parseOvers(home.overs) === null || parseOvers(away.overs) === null) {
        return setError("Enter overs like 18.3 (18 overs and 3 balls).");
      }
      payload.home = toSide(home);
      payload.away = toSide(away);
      if (kind === "win") {
        payload.winner = payload.home.runs > payload.away.runs
          ? match.teams.home._id : match.teams.away._id;
      } else if (knockout) {
        if (!winner) return setError("Choose who won the tie-break.");
        payload.winner = winner;
        payload.tieBreak = "Super over";
      }
    }

    setSaving(true);
    try {
      await tournamentsService.recordResult(tournamentId, match._id, payload);
      onSaved();
    } catch (e) {
      setError(e?.response?.data?.message || "Could not save the result");
      setSaving(false);
    }
  };

  if (tieBreakOnly) {
    return (
      <Modal title="Tie-break winner" onClose={onClose}>
        <p className="mb-4 text-sm text-slate-500">
          The scores were level after both innings. Scoring does not support super overs yet, so record who won the tie-break.
        </p>
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm font-bold text-slate-700">Winner
            <select value={winner} onChange={(e) => setWinner(e.target.value)} className={`${inputClass} mt-1.5 font-normal`}>
              <option value="">Select…</option>
              <option value={match.teams.home._id}>{match.teams.home.name}</option>
              <option value={match.teams.away._id}>{match.teams.away.name}</option>
            </select>
          </label>
          <label className="block text-sm font-bold text-slate-700">Note (optional)
            <input maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={`${inputClass} mt-1.5 font-normal`} placeholder="e.g. Super over, bowl-out" />
          </label>
          {error && <Notice tone="red">{error}</Notice>}
          <div className="flex justify-end gap-3">
            <button type="button" onClick={onClose} className={secondaryButton}>Cancel</button>
            <button disabled={saving} className={primaryButton}>{saving ? "Saving…" : "Save winner"}</button>
          </div>
        </form>
      </Modal>
    );
  }

  const kinds = [["win", "Win"], ["tie", "Tie"], ...(knockout ? [] : [["no_result", "No result"]])];

  return (
    <Modal title={existing ? "Edit result" : "Record result"} onClose={onClose}>
      <p className="mb-4 text-sm text-slate-500">
        <b className="text-slate-800">{match.teams.home.name}</b> vs <b className="text-slate-800">{match.teams.away.name}</b>
        {" · "}{overs} overs. The points table updates from this result.
      </p>
      <form onSubmit={submit} className="space-y-4">
        <div role="radiogroup" aria-label="Result type" className="grid grid-cols-3 gap-2">
          {kinds.map(([value, label]) => (
            <button type="button" key={value} role="radio" aria-checked={kind === value} onClick={() => setKind(value)}
              className={`rounded-xl border px-3 py-2 text-sm font-bold ${kind === value ? "border-rscc-blue bg-blue-50 text-rscc-blue" : "border-slate-200 text-slate-600"}`}>
              {label}
            </button>
          ))}
        </div>

        {kind !== "no_result" && (
          <>
            <ScoreInputs label={match.teams.home.name} value={home} onChange={setHome} maxOvers={overs} />
            <ScoreInputs label={match.teams.away.name} value={away} onChange={setAway} maxOvers={overs} />
            <p className="text-xs text-slate-400">If a side was bowled out, its overs count as the full {overs} for net run rate.</p>
          </>
        )}

        {kind === "tie" && knockout && (
          <label className="block text-sm font-bold text-slate-700">Tie-break winner
            <select value={winner} onChange={(e) => setWinner(e.target.value)} className={`${inputClass} mt-1.5 font-normal`}>
              <option value="">Select…</option>
              <option value={match.teams.home._id}>{match.teams.home.name}</option>
              <option value={match.teams.away._id}>{match.teams.away.name}</option>
            </select>
          </label>
        )}

        <label className="block text-sm font-bold text-slate-700">Note (optional)
          <input maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={`${inputClass} mt-1.5 font-normal`} placeholder="e.g. DLS applied, rain-shortened" />
        </label>

        {error && <Notice tone="red">{error}</Notice>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className={secondaryButton}>Cancel</button>
          <button disabled={saving} className={primaryButton}>{saving ? "Saving…" : "Save result"}</button>
        </div>
      </form>
    </Modal>
  );
}
