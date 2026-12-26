/**
 * Last-write-wins merge of attendance entries, per player per session date.
 * "Write time" is the client's clientTimestamp (when the coach tapped), so an
 * offline write made earlier cannot overwrite a newer one that synced first.
 * updatedAt / updatedBy are always the SERVER time and acting user.
 * Pure: no database access.
 */
export const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;

const STATUSES = ["Present", "Late", "Absent"];

export function effectiveTimestamp(raw, now) {
  const t = Number(raw);
  if (!Number.isFinite(t) || t <= 0) return now;
  return Math.min(t, now + MAX_FUTURE_SKEW_MS); // a wrong device clock cannot win forever
}

export function mergeAttendanceEntries(existing = [], incoming = [], { now = Date.now(), userId } = {}) {
  const byPlayer = new Map();
  for (const e of existing) {
    byPlayer.set(String(e.player?._id ?? e.player), {
      player: e.player?._id ?? e.player,
      status: e.status,
      note: e.note || "",
      clientTimestamp: e.clientTimestamp ?? (e.updatedAt ? new Date(e.updatedAt).getTime() : 0),
      updatedAt: e.updatedAt,
      updatedBy: e.updatedBy,
    });
  }
  const applied = [];
  const ignored = [];
  for (const e of incoming) {
    const key = String(e.player?._id ?? e.player);
    if (!key || key === "undefined" || !STATUSES.includes(e.status)) { ignored.push({ player: key, reason: "invalid" }); continue; }
    const ts = effectiveTimestamp(e.clientTimestamp, now);
    const current = byPlayer.get(key);
    if (current && current.clientTimestamp > ts) { ignored.push({ player: key, reason: "stale" }); continue; }
    byPlayer.set(key, {
      player: e.player?._id ?? e.player,
      status: e.status,
      note: String(e.note || "").slice(0, 300),
      clientTimestamp: ts,
      updatedAt: new Date(now),
      updatedBy: userId,
    });
    applied.push(key);
  }
  return { entries: [...byPlayer.values()], applied, ignored };
}
