import { useState } from "react";
import { AlertTriangle, Check, CloudOff, RefreshCw, Wifi } from "lucide-react";
import useSyncStatus from "../hooks/useSyncStatus";
import { discardItems, retryFailed, syncNow } from "../offline/manager";

const describe = (item) => {
  if (item.kind === "scoring_event") {
    const p = item.payload;
    return `Scoring · ${p.type === "ball" ? `ball${p.extra ? ` (${p.extra})` : ""}, ${p.runs ?? 0} run${p.runs === 1 ? "" : "s"}${p.wicket ? ", wicket" : ""}` : p.type.replace("_", " ")} (#${p.seq})`;
  }
  if (item.kind === "attendance") return `Attendance · ${item.scope} (${item.payload.entries?.length || 0} players)`;
  return item.kind;
};

/** Header chip: online/offline, pending, syncing, synced, failed. Opens the review panel. */
export default function SyncStatus() {
  const s = useSyncStatus({ withItems: true });
  const [open, setOpen] = useState(false);
  const failed = s.items.filter((i) => i.status === "failed");
  const pending = s.items.filter((i) => i.status === "pending");

  let tone = "bg-emerald-50 text-emerald-700";
  let icon = <Check size={13} />;
  let label = "Synced";
  if (failed.length) { tone = "bg-red-50 text-red-700"; icon = <AlertTriangle size={13} />; label = `${failed.length} need review`; }
  else if (!s.online) { tone = "bg-amber-50 text-amber-800"; icon = <CloudOff size={13} />; label = pending.length ? `Offline · ${pending.length} pending` : "Offline"; }
  else if (s.syncing) { tone = "bg-blue-50 text-blue-700"; icon = <RefreshCw size={13} className="motion-safe:animate-spin" />; label = "Syncing…"; }
  else if (pending.length) { tone = "bg-amber-50 text-amber-800"; icon = <RefreshCw size={13} />; label = `${pending.length} pending`; }
  else if (s.stale) { tone = "bg-amber-50 text-amber-800"; icon = <CloudOff size={13} />; label = "Data may be outdated"; }

  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`Sync status: ${label}`}
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${tone}`}>
        {icon}<span className="hidden sm:inline">{label}</span>
      </button>
      {open && (
        <div role="dialog" aria-label="Sync details" className="absolute right-0 top-11 z-50 w-[min(92vw,24rem)] rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-xl">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-2 font-black">{s.online ? <Wifi size={15} className="text-emerald-600" /> : <CloudOff size={15} className="text-amber-600" />}{s.online ? "Online" : "Offline"}</p>
            <button onClick={() => setOpen(false)} className="text-xs font-bold text-slate-500">Close</button>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {s.lastSyncedAt ? `Last synced ${new Date(s.lastSyncedAt).toLocaleTimeString()}.` : "Nothing synced in this session yet."}
            {s.stale && " Lists on screen are from the last copy saved on this device and may be outdated."}
          </p>

          {!items(s).length && <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">Everything is saved to the server.</p>}

          {items(s).length > 0 && (
            <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto">
              {items(s).map((i) => (
                <li key={i.id} className={`rounded-xl px-3 py-2 text-xs ${i.status === "failed" ? "bg-red-50 text-red-800" : "bg-slate-50 text-slate-700"}`}>
                  <p className="font-bold">{describe(i)}</p>
                  <p className="mt-0.5 opacity-80">
                    {i.status === "failed" ? `Refused: ${i.lastError}` : i.attempts ? `Retry ${i.attempts} · ${i.lastError || "offline"}` : "Waiting to send"}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={syncNow} disabled={s.syncing || !pending.length} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Sync now</button>
            {failed.length > 0 && (
              <>
                <button onClick={() => retryFailed()} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold">Retry held</button>
                <button onClick={() => { if (window.confirm(`Permanently discard ${failed.length} held entr${failed.length === 1 ? "y" : "ies"}? This cannot be undone.`)) discardItems(failed.map((f) => f.id)); }}
                  className="rounded-lg border border-red-300 px-3 py-2 text-xs font-bold text-red-700">Discard…</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function items(s) { return s.items; }
