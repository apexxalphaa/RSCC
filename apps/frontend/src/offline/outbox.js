/**
 * The sync queue. Every item has a client UUID, a timestamp, a type and a
 * payload. Items are never removed except (a) after the server confirmed them
 * or (b) when a person explicitly discards them. Failures are kept with the
 * reason so they can be reviewed, retried or discarded.
 *
 * status: "pending" (will be sent) | "failed" (server refused; needs a person)
 */
export const BACKOFF_BASE_MS = 2000;
export const BACKOFF_MAX_MS = 5 * 60 * 1000;

/** Exponential backoff with +/-20% jitter. attempts counts failures so far (>=1). */
export function backoffDelay(attempts, random = Math.random) {
  const raw = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, attempts - 1));
  return Math.round(raw * (0.8 + random() * 0.4));
}

const uuid = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;

export function createOutbox(store, { now = () => Date.now(), id = uuid } = {}) {
  const listeners = new Set();
  const notify = () => listeners.forEach((fn) => fn());

  const sorted = (items) => items.sort((a, b) => a.createdAt - b.createdAt || a.order - b.order);
  let counter = 0;

  return {
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    /** `clientId` makes the server write idempotent; reuse it for the event/entry itself. */
    async enqueue({ kind, scope, payload, clientId }) {
      const item = {
        id: clientId || id(), kind, scope: String(scope), payload,
        createdAt: now(), order: counter++, status: "pending",
        attempts: 0, nextAttemptAt: 0, lastError: "",
      };
      await store.put(item);
      notify();
      return item;
    },

    async list(filter = {}) {
      const all = sorted(await store.all());
      return all.filter((i) => (!filter.kind || i.kind === filter.kind)
        && (!filter.scope || i.scope === String(filter.scope))
        && (!filter.status || i.status === filter.status));
    },

    async remove(ids) {
      for (const itemId of [].concat(ids)) await store.remove(itemId);
      notify();
    },

    /** Network trouble: stay pending, schedule the next try. */
    async recordRetry(items, message, random) {
      for (const item of items) {
        const attempts = item.attempts + 1;
        await store.put({ ...item, attempts, lastError: message || "", nextAttemptAt: now() + backoffDelay(attempts, random) });
      }
      notify();
    },

    /** The server refused it: hold for review, never retried automatically. */
    async markFailed(items, message) {
      for (const item of items) await store.put({ ...item, status: "failed", lastError: message || "Rejected by the server" });
      notify();
    },

    /** Connectivity returned: forget backoff so pending items go out immediately. */
    async wake() {
      for (const item of (await store.all()).filter((i) => i.status === "pending" && i.nextAttemptAt)) {
        await store.put({ ...item, nextAttemptAt: 0 });
      }
    },

    /** A person asked to try again now. */
    async requeue(items) {
      for (const item of items) await store.put({ ...item, status: "pending", attempts: 0, nextAttemptAt: 0, lastError: "" });
      notify();
    },
  };
}

/** Items that may be attempted now. */
export const dueItems = (items, at) => items.filter((i) => i.status === "pending" && i.nextAttemptAt <= at);
