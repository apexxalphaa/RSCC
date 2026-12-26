import { useState } from "react";
import { Modal, Notice, inputClass, primaryButton, secondaryButton } from "../tournaments/shared";
import { WICKET_LABEL, nameOf } from "./format";

const ALL_KINDS = ["bowled", "caught", "lbw", "stumped", "run_out", "hit_wicket", "obstructing_field", "hit_ball_twice"];
const LIMITED = {
  noball: ["run_out", "obstructing_field", "hit_ball_twice"],
  freehit: ["run_out", "obstructing_field", "hit_ball_twice"],
  wide: ["run_out", "stumped", "hit_wicket", "obstructing_field"],
};

// Only offers dismissals that are legal for this delivery; the engine re-checks them anyway.
export default function WicketModal({ extra, freeHit, striker, nonStriker, fieldingXI, players, onSubmit, onClose }) {
  const kinds = extra === "noball" ? LIMITED.noball : freeHit ? LIMITED.freehit : extra === "wide" ? LIMITED.wide : ALL_KINDS;
  const [kind, setKind] = useState(kinds[0]);
  const [playerOut, setPlayerOut] = useState(striker);
  const [fielder, setFielder] = useState("");
  const [runs, setRuns] = useState(0);
  const [crossed, setCrossed] = useState(false);
  const [error, setError] = useState("");

  const runOut = kind === "run_out" || kind === "obstructing_field";
  const needsFielder = kind === "caught" || kind === "stumped";
  const showFielder = needsFielder || kind === "run_out";

  const submit = (event) => {
    event.preventDefault();
    if (needsFielder && !fielder) return setError("Choose the fielder");
    const wicket = {
      kind,
      playerOut: runOut ? playerOut : striker,
      fielder: showFielder && fielder ? fielder : undefined,
      crossed: kind === "caught" ? crossed : false,
    };
    const result = onSubmit({ wicket, runs: runOut ? Number(runs) : 0 });
    if (result && !result.ok) setError(result.error);
  };

  return (
    <Modal title="Wicket" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div role="radiogroup" aria-label="Dismissal type" className="grid grid-cols-2 gap-2">
          {kinds.map((k) => (
            <button type="button" key={k} role="radio" aria-checked={kind === k} onClick={() => { setKind(k); setError(""); }}
              className={`rounded-xl border px-3 py-2.5 text-sm font-bold ${kind === k ? "border-red-500 bg-red-50 text-red-700" : "border-slate-200 text-slate-600"}`}>
              {WICKET_LABEL[k]}
            </button>
          ))}
        </div>

        {runOut && (
          <label className="block text-sm font-bold text-slate-700">Who is out?
            <select value={playerOut} onChange={(e) => setPlayerOut(e.target.value)} className={`${inputClass} mt-1.5 font-normal`}>
              <option value={striker}>{nameOf(players, striker)} (striker)</option>
              <option value={nonStriker}>{nameOf(players, nonStriker)} (non-striker)</option>
            </select>
          </label>
        )}

        {showFielder && (
          <label className="block text-sm font-bold text-slate-700">
            {kind === "stumped" ? "Wicketkeeper" : kind === "run_out" ? "Fielder (optional)" : "Caught by"}
            <select value={fielder} onChange={(e) => setFielder(e.target.value)} className={`${inputClass} mt-1.5 font-normal`}>
              <option value="">Select…</option>
              {fieldingXI.map((id) => <option key={id} value={id}>{nameOf(players, id)}</option>)}
            </select>
          </label>
        )}

        {kind === "run_out" && (
          <label className="block text-sm font-bold text-slate-700">Runs completed before the run out
            <input type="number" min="0" max="6" value={runs} onChange={(e) => setRuns(e.target.value)} className={`${inputClass} mt-1.5 font-normal`} />
          </label>
        )}

        {kind === "caught" && (
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={crossed} onChange={(e) => setCrossed(e.target.checked)} />
            The batters had crossed when the catch was taken
          </label>
        )}

        {error && <Notice tone="red">{error}</Notice>}
        <div className="flex justify-end gap-3">
          <button type="button" className={secondaryButton} onClick={onClose}>Cancel</button>
          <button className={`${primaryButton} !bg-red-600 hover:!bg-red-700`}>Confirm wicket</button>
        </div>
      </form>
    </Modal>
  );
}
