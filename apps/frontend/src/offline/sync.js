import { dueItems } from "./outbox.js";

/**
 * Drain the outbox through per-kind handlers.
 *   handlers[kind](scope, items) -> Promise<{ results: [{ id, status, message? }] }>
 *     status: "applied" | "duplicate" | "rejected" | "skipped"
 * A handler that throws an error WITHOUT an HTTP response (or a 5xx / 408 / 429)
 * is treated as "offline": items stay pending and back off. A rejected item is
 * held as failed (never dropped); the rest of its scope stays pending because
 * later events depend on earlier ones, and is retried after a person resolves it.
 *
 * Items are processed per (kind, scope) in creation order, so ball order is kept.
 */
export const isNetworkError = (error) => {
  const status = error?.response?.status;
  return !status || status >= 500 || status === 408 || status === 429;
};

export async function drainOutbox(outbox, handlers, { now = Date.now(), random } = {}) {
  const all = await outbox.list();
  // A failed item blocks later items of the same scope until it is resolved.
  const blocked = new Set(all.filter((i) => i.status === "failed").map((i) => `${i.kind}|${i.scope}`));
  const due = dueItems(all, now).filter((i) => !blocked.has(`${i.kind}|${i.scope}`));

  const groups = new Map();
  for (const item of due) {
    const key = `${item.kind}|${item.scope}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }

  const summary = { applied: 0, duplicate: 0, failed: 0, offline: false, groups: groups.size };
  for (const items of groups.values()) {
    const { kind, scope } = items[0];
    const handler = handlers[kind];
    if (!handler) continue;
    let response;
    try {
      response = await handler(scope, items);
    } catch (error) {
      if (isNetworkError(error)) {
        await outbox.recordRetry(items, error?.message || "Offline", random);
        summary.offline = true;
        break; // no point trying other groups while the network is down
      }
      await outbox.markFailed(items.slice(0, 1), error?.response?.data?.message || error.message);
      summary.failed += 1;
      continue;
    }
    const byId = new Map(response.results.map((r) => [r.id, r]));
    const done = [];
    for (const item of items) {
      const r = byId.get(item.id);
      if (!r || r.status === "skipped") continue;
      if (r.status === "applied" || r.status === "duplicate") { done.push(item.id); summary[r.status] += 1; }
      else if (r.status === "rejected") { await outbox.markFailed([item], r.message); summary.failed += 1; }
    }
    if (done.length) await outbox.remove(done);
  }
  return summary;
}
