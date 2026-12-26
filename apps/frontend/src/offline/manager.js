import { createIdbStore } from "./store.js";
import { createOutbox } from "./outbox.js";
import { drainOutbox } from "./sync.js";
import { createHandlers } from "./handlers.js";
import api, { scoringService, attendanceService } from "../services/api";
import { installReadCache } from "./readCache.js";

/**
 * Browser singleton: owns the outbox, runs the sync loop and publishes status.
 * Status: online, syncing, pending, failed, lastSyncedAt, stale (read-only data
 * was served from the local snapshot).
 */
const store = createIdbStore();
export const outbox = createOutbox(store);

const viewListeners = new Set();
export const onScoringView = (fn) => { viewListeners.add(fn); return () => viewListeners.delete(fn); };

const handlers = createHandlers({
  scoringService, attendanceService,
  onScoringView: (matchId, view) => viewListeners.forEach((fn) => fn(matchId, view)),
});

let status = { online: typeof navigator === "undefined" ? true : navigator.onLine, syncing: false, pending: 0, failed: 0, lastSyncedAt: null, stale: false };
const statusListeners = new Set();
const setStatus = (patch) => { status = { ...status, ...patch }; statusListeners.forEach((fn) => fn(status)); };
export const getStatus = () => status;
export const subscribeStatus = (fn) => { statusListeners.add(fn); return () => statusListeners.delete(fn); };
export const markStale = (stale) => { if (status.stale !== stale) setStatus({ stale }); };

async function refreshCounts() {
  const items = await outbox.list();
  setStatus({
    pending: items.filter((i) => i.status === "pending").length,
    failed: items.filter((i) => i.status === "failed").length,
  });
  return items;
}

let running = false;
let timer = null;

export async function syncNow() {
  if (running) return;
  running = true;
  setStatus({ syncing: true });
  try {
    const summary = await drainOutbox(outbox, handlers);
    if (summary.offline) setStatus({ online: false });
    else if (summary.applied || summary.duplicate) setStatus({ online: true, lastSyncedAt: Date.now() });
  } finally {
    running = false;
    const items = await refreshCounts();
    setStatus({ syncing: false });
    schedule(items);
  }
}

// Wake up when the next pending item is due (backoff), or poll slowly while idle-offline.
function schedule(items) {
  clearTimeout(timer);
  const pending = items.filter((i) => i.status === "pending");
  if (!pending.length) return;
  const next = Math.min(...pending.map((i) => i.nextAttemptAt));
  timer = setTimeout(syncNow, Math.max(1000, next - Date.now()));
}

export async function enqueue(entry) {
  const item = await outbox.enqueue(entry);
  await refreshCounts();
  syncNow();
  return item;
}

export const retryFailed = async (filter = {}) => {
  await outbox.requeue(await outbox.list({ ...filter, status: "failed" }));
  await syncNow();
};
export const discardItems = async (ids) => { await outbox.remove(ids); await refreshCounts(); };

export const saveSnapshot = (key, value) => store.setSnapshot(key, { value, savedAt: Date.now() }).catch(() => {});
export const loadSnapshot = (key) => store.getSnapshot(key).catch(() => null);

if (typeof window !== "undefined") {
  window.addEventListener("online", () => { setStatus({ online: true }); outbox.wake().then(syncNow); });
  window.addEventListener("offline", () => setStatus({ online: false }));
  refreshCounts().then(() => syncNow());
}

installReadCache(api, { save: saveSnapshot, load: loadSnapshot, setStale: markStale });
