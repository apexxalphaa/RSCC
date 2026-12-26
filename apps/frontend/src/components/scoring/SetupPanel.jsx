import { useEffect, useRef, useState } from "react";
import { Notice, Panel, inputClass, primaryButton, secondaryButton } from "../tournaments/shared";

/** Add one-off players right here: no registration needed. Names: one per line or comma separated. */
function AddPlayers({ onAdd, teamName }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event) => {
    event.preventDefault();
    if (!text.trim()) return;
    setBusy(true); setError("");
    try { await onAdd(text); setText(""); }
    catch (e) { setError(e?.response?.data?.message || "Could not add players"); }
    finally { setBusy(false); }
  };
  return (
    <div className="mt-3 border-t border-slate-100 pt-3">
      <label className="block text-xs font-bold text-slate-600" htmlFor={`add-${teamName}`}>Add players to {teamName}</label>
      <div className="mt-1.5 flex gap-2">
        <textarea id={`add-${teamName}`} rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder="Names, comma or one per line"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) submit(e); }} className={`${inputClass} min-h-0 flex-1 py-2 text-sm`} />
        <button type="button" onClick={submit} disabled={busy || !text.trim()} className={`${secondaryButton} shrink-0 px-3 py-2 text-sm`}>{busy ? "Adding…" : "Add"}</button>
      </div>
      {error && <p role="alert" className="mt-1.5 text-xs font-semibold text-red-600">{error}</p>}
    </div>
  );
}

function SquadPicker({ title, squad, selected, onToggle, onSelectAll, onAdd }) {
  return (
    <fieldset className="rounded-2xl border border-slate-200 p-4">
      <legend className="px-1 text-sm font-black">{title} <span className="font-normal text-slate-400">({selected.length} selected)</span></legend>
      {squad.length > 0 && (
        <button type="button" onClick={onSelectAll} className="mb-2 text-xs font-bold text-rscc-blue">
          {selected.length === squad.length ? "Clear all" : "Select all"}
        </button>
      )}
      {squad.length === 0 && <p className="py-2 text-sm text-slate-400">No players yet. Add them below.</p>}
      <div className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">
        {squad.map((p) => {
          const checked = selected.includes(p.id);
          return (
            <label key={p.id} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${checked ? "border-rscc-blue bg-blue-50" : "border-slate-200"}`}>
              <input type="checkbox" checked={checked} onChange={() => onToggle(p.id)} />
              <span className="font-semibold">{p.name}</span>
              {p.role && <span className="ml-auto text-xs text-slate-400">{p.role}</span>}
            </label>
          );
        })}
      </div>
      <AddPlayers onAdd={onAdd} teamName={title} />
    </fieldset>
  );
}

export default function SetupPanel({ view, onSave, onAddPlayers }) {
  const { match, squads } = view;
  const [tossWinner, setTossWinner] = useState("");
  const [decision, setDecision] = useState("bat");
  const [xi, setXI] = useState({ home: [], away: [] });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const known = useRef({ home: new Set(), away: new Set() });

  // New squad members (loaded or just added) are selected by default, up to 11 per side,
  // so a typical match needs no ticking at all. People can still untick anyone.
  useEffect(() => {
    setXI((cur) => {
      const next = { ...cur };
      for (const side of ["home", "away"]) {
        const fresh = squads[side].filter((p) => !known.current[side].has(p.id)).map((p) => p.id);
        fresh.forEach((id) => known.current[side].add(id));
        if (fresh.length) next[side] = [...cur[side], ...fresh].slice(0, 11);
      }
      return next;
    });
  }, [squads]);

  const toggle = (side, id) =>
    setXI((cur) => ({ ...cur, [side]: cur[side].includes(id) ? cur[side].filter((x) => x !== id) : [...cur[side], id] }));
  const selectAll = (side) =>
    setXI((cur) => ({ ...cur, [side]: cur[side].length === squads[side].length ? [] : squads[side].map((p) => p.id).slice(0, 11) }));

  const submit = async (event) => {
    event.preventDefault();
    setError(""); setSaving(true);
    try {
      await onSave({ tossWinner, decision, homeXI: xi.home, awayXI: xi.away });
    } catch (e) {
      setError(e?.response?.data?.message || "Could not save the match setup");
      setSaving(false);
    }
  };

  const valid = tossWinner && xi.home.length >= 2 && xi.away.length >= 2;
  const hint = !xi.home.length || !xi.away.length ? "Add or select at least 2 players for each team."
    : xi.home.length < 2 || xi.away.length < 2 ? "Each team needs at least 2 players."
      : !tossWinner ? "Choose who won the toss." : "";

  return (
    <form onSubmit={submit} className="space-y-5">
      <Panel>
        <h2 className="text-lg font-black">Toss</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-bold text-slate-700">Toss won by
            <select required value={tossWinner} onChange={(e) => setTossWinner(e.target.value)} className={`${inputClass} mt-1.5 font-normal`}>
              <option value="">Select team…</option>
              <option value={match.teams.home._id}>{match.teams.home.name}</option>
              <option value={match.teams.away._id}>{match.teams.away.name}</option>
            </select>
          </label>
          <div>
            <span className="text-sm font-bold text-slate-700">Elected to</span>
            <div role="radiogroup" aria-label="Toss decision" className="mt-1.5 grid grid-cols-2 gap-2">
              {[["bat", "Bat first"], ["bowl", "Bowl first"]].map(([value, label]) => (
                <button type="button" key={value} role="radio" aria-checked={decision === value} onClick={() => setDecision(value)}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-bold ${decision === value ? "border-rscc-blue bg-blue-50 text-rscc-blue" : "border-slate-200 text-slate-600"}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Panel>

      <Panel>
        <h2 className="mb-1 text-lg font-black">Playing XI</h2>
        <p className="mb-3 text-sm text-slate-500">Match length is {match.overs} overs. Everyone in the squad is selected to start with (up to 11); untick anyone who is not playing, or add players who are missing.</p>
        <div className="grid gap-4 lg:grid-cols-2">
          {["home", "away"].map((side) => (
            <SquadPicker key={side} title={match.teams[side].name} squad={squads[side]} selected={xi[side]}
              onToggle={(id) => toggle(side, id)} onSelectAll={() => selectAll(side)}
              onAdd={(text) => onAddPlayers(side, text)} />
          ))}
        </div>
      </Panel>

      {error && <Notice tone="red">{error}</Notice>}
      <div className="flex items-center justify-end gap-4">
        {hint && <p className="text-sm text-slate-500">{hint}</p>}
        <button disabled={!valid || saving} className={primaryButton}>{saving ? "Saving…" : "Save setup and start scoring"}</button>
      </div>
    </form>
  );
}
