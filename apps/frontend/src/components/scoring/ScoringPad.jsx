import { useEffect } from "react";
import { Undo2 } from "lucide-react";

const EXTRA_MODES = [
  ["wide", "Wide", "w"],
  ["noball", "No ball", "n"],
  ["bye", "Bye", "b"],
  ["legbye", "Leg bye", "l"],
];

const HELP = {
  wide: "Wide: tap the extra runs run (0 for just the wide).",
  noball: "No ball: tap the runs scored off the bat.",
  bye: "Byes: tap the number of byes run.",
  legbye: "Leg byes: tap the number of leg byes run.",
};

// Large thumb-friendly buttons. Keyboard: 0-6 runs, w/n/b/l extras, x wicket, Esc cancel, Ctrl+Z undo.
export default function ScoringPad({ disabled, mode, setMode, freeHit, onRuns, onWicket, onUndo, canUndo }) {
  useEffect(() => {
    const onKey = (event) => {
      const tag = event.target?.tagName;
      if (disabled || event.altKey || event.metaKey) return;
      if (["INPUT", "SELECT", "TEXTAREA"].includes(tag) || document.querySelector("[role=dialog]")) return;
      const key = event.key.toLowerCase();
      if ((event.ctrlKey) && key === "z") { event.preventDefault(); if (canUndo) onUndo(); return; }
      if (event.ctrlKey) return;
      if (/^[0-6]$/.test(key)) { event.preventDefault(); onRuns(Number(key)); return; }
      if (key === "x") { event.preventDefault(); onWicket(); return; }
      if (key === "escape") { setMode(null); return; }
      const extra = EXTRA_MODES.find(([, , k]) => k === key);
      if (extra) { event.preventDefault(); setMode(mode === extra[0] ? null : extra[0]); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [disabled, mode, onRuns, onWicket, onUndo, setMode, canUndo]);

  const runs = mode === "bye" || mode === "legbye" ? [1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4, 5, 6];
  const runTone = (n) =>
    n === 4 ? "bg-emerald-600 text-white hover:bg-emerald-700"
      : n === 6 ? "bg-violet-600 text-white hover:bg-violet-700"
        : "bg-slate-100 text-slate-900 hover:bg-slate-200";

  return (
    <section aria-label="Scoring pad" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      {freeHit && !mode && <p className="rounded-lg bg-amber-100 px-3 py-1.5 text-center text-xs font-black text-amber-800">FREE HIT: only a run out is possible</p>}
      {mode && <p className="rounded-lg bg-blue-50 px-3 py-1.5 text-center text-xs font-bold text-rscc-blue">{HELP[mode]}</p>}

      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {runs.map((n) => (
          <button
            key={n}
            disabled={disabled}
            onClick={() => onRuns(n)}
            aria-label={mode === "wide" ? `Wide plus ${n}` : `${n} run${n === 1 ? "" : "s"}`}
            className={`h-16 rounded-2xl text-2xl font-black transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rscc-blue ${runTone(n)}`}
          >
            {n}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-4 gap-2">
        {EXTRA_MODES.map(([value, label, key]) => (
          <button
            key={value}
            disabled={disabled}
            aria-pressed={mode === value}
            onClick={() => setMode(mode === value ? null : value)}
            className={`h-12 rounded-xl border text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${mode === value ? "border-amber-500 bg-amber-100 text-amber-900" : "border-slate-200 text-slate-700 hover:bg-slate-50"}`}
          >
            {label} <kbd className="ml-1 hidden rounded bg-slate-100 px-1 text-[10px] font-semibold text-slate-400 sm:inline">{key}</kbd>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button disabled={disabled} onClick={onWicket}
          className="h-14 rounded-2xl bg-red-600 text-lg font-black text-white transition hover:bg-red-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40">
          Wicket <kbd className="ml-1 hidden rounded bg-red-700 px-1 text-[10px] font-semibold text-red-200 sm:inline">x</kbd>
        </button>
        <button disabled={!canUndo} onClick={onUndo}
          className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl border border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">
          <Undo2 size={16} />Undo last
        </button>
      </div>
    </section>
  );
}
