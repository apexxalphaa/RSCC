import { useEffect } from "react";
import { X } from "lucide-react";

export const STAGE_LABEL = {
  league: "League",
  quarterfinal: "Quarter-final",
  semifinal: "Semi-final",
  final: "Final",
};

export const FORMAT_LABEL = {
  round_robin: "Round robin",
  knockout: "Knockout",
  league_knockout: "League + knockout",
};

export const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Date TBC";

export const teamName = (team) => team?.shortName || team?.name || "TBD";

export const getRole = () => {
  try {
    const user = JSON.parse(localStorage.getItem("user") || "null");
    return user?.role === "viewer" ? "player" : user?.role || "player";
  } catch {
    return "player";
  }
};

export const canManage = () => ["admin", "coach"].includes(getRole());

// Cricket overs notation: "18.3" = 18 overs and 3 balls.
export const ballsToOvers = (balls) => `${Math.floor((balls || 0) / 6)}.${(balls || 0) % 6}`;

export function parseOvers(text) {
  const value = String(text ?? "").trim();
  if (!/^\d+(\.[0-5])?$/.test(value)) return null;
  const [overs, balls = "0"] = value.split(".");
  return Number(overs) * 6 + Number(balls);
}

const TONES = {
  upcoming: "bg-amber-50 text-amber-700 ring-amber-200",
  ongoing: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  completed: "bg-slate-100 text-slate-600 ring-slate-200",
  live: "bg-red-50 text-red-700 ring-red-200",
  info: "bg-blue-50 text-rscc-blue ring-blue-200",
};

export function Pill({ tone = "info", children }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold capitalize ring-1 ring-inset ${TONES[tone]}`}>
      {children}
    </span>
  );
}

export function LiveDot() {
  return (
    <Pill tone="live">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-60 motion-safe:animate-ping" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-red-600" />
      </span>
      Live
    </Pill>
  );
}

export const Panel = ({ children, className = "" }) => (
  <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_12px_rgb(15,23,42,0.035)] ${className}`}>
    {children}
  </section>
);

export const Notice = ({ children, tone = "slate" }) => (
  <div
    role={tone === "red" ? "alert" : "status"}
    className={`rounded-xl px-4 py-3 text-sm ${tone === "red" ? "bg-red-50 text-red-700" : tone === "amber" ? "bg-amber-50 text-amber-800" : "bg-slate-50 text-slate-600"}`}
  >
    {children}
  </div>
);

export const Skeleton = ({ className = "" }) => (
  <div className={`rounded-xl bg-slate-100 motion-safe:animate-pulse ${className}`} aria-hidden="true" />
);

export function EmptyState({ title, children, action }) {
  return (
    <Panel className="py-12 text-center">
      <h3 className="text-base font-black text-slate-900">{title}</h3>
      {children && <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">{children}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </Panel>
  );
}

export const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rscc-blue disabled:cursor-not-allowed disabled:opacity-50";
export const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rscc-blue disabled:cursor-not-allowed disabled:opacity-50";
export const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-rscc-blue focus:outline-none focus:ring-2 focus:ring-blue-100";

export function Modal({ title, onClose, children, dismissible = true }) {
  useEffect(() => {
    if (!dismissible) return undefined;
    const onKey = (event) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, dismissible]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4" onMouseDown={dismissible ? onClose : undefined}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-lg sm:rounded-3xl"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-black">{title}</h2>
          {dismissible && (
            <button onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
              <X size={18} />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}
