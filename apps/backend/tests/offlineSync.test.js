import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryStore } from "../../frontend/src/offline/store.js";
import { createOutbox, backoffDelay, BACKOFF_MAX_MS } from "../../frontend/src/offline/outbox.js";
import { drainOutbox, isNetworkError } from "../../frontend/src/offline/sync.js";
import { shouldCache, cacheKey } from "../../frontend/src/offline/readCache.js";
import { replay, tryReplay, summarize, ScoringError } from "../utils/cricketEngine.js";
import { mergeAttendanceEntries, effectiveTimestamp } from "../utils/attendanceMerge.js";

const players = (p, n) => Array.from({ length: n }, (_, i) => `${p}${i + 1}`);
const config = { overs: 5, battingFirst: "home", teams: { home: { players: players("h", 11) }, away: { players: players("a", 11) } } };

/** A faithful miniature of the server's append rules (idempotent, strict seq, engine-validated). */
function fakeServer() {
  const log = [];
  const handler = async (_scope, items) => {
    const results = [];
    let stopped = false;
    for (const item of items) {
      const e = item.payload;
      if (stopped) { results.push({ id: item.id, status: "skipped" }); continue; }
      const dup = log.find((l) => l.clientId === e.clientId);
      if (dup) { results.push({ id: item.id, status: "duplicate" }); continue; }
      if (e.seq !== log.length + 1) { stopped = true; results.push({ id: item.id, status: "rejected", message: "out of sync" }); continue; }
      const res = tryReplay(config, [...log, e]);
      if (res.error) { stopped = true; results.push({ id: item.id, status: "rejected", message: res.error }); continue; }
      log.push(e);
      results.push({ id: item.id, status: "applied" });
    }
    return { results };
  };
  return { log, handler };
}

const scorer = () => {
  const events = [{ type: "innings_start", striker: "h1", nonStriker: "h2", bowler: "a1" }];
  const runs = [1, 4, 0, 6, 2, 0, 1, 3, 0, 4, 1, 1];
  runs.forEach((r, i) => {
    if (i === 6) events.push({ type: "bowler_change", bowler: "a2" }); // over break
    events.push({ type: "ball", runs: r });
  });
  events.push({ type: "undo" }); // a correction mid-log
  return events.map((e, i) => ({ ...e, clientId: `c${i}`, seq: i + 1 }));
};

test("backoff grows exponentially, is capped, and jitters within 20%", () => {
  const mid = () => 0.5;
  assert.equal(backoffDelay(1, mid), 2000);
  assert.equal(backoffDelay(2, mid), 4000);
  assert.equal(backoffDelay(3, mid), 8000);
  assert.equal(backoffDelay(30, mid), BACKOFF_MAX_MS);
  assert.ok(backoffDelay(3, () => 0) >= 8000 * 0.8 - 1);
  assert.ok(backoffDelay(3, () => 0.999) <= 8000 * 1.2 + 1);
});

test("offline: events stay queued with backoff; nothing is lost; then they sync in order", async () => {
  let t = 1000;
  const outbox = createOutbox(createMemoryStore(), { now: () => t });
  const events = scorer();
  for (const e of events) await outbox.enqueue({ kind: "scoring_event", scope: "m1", payload: e, clientId: e.clientId });

  const down = async () => { throw new Error("Network Error"); };
  const first = await drainOutbox(outbox, { scoring_event: down }, { now: t, random: () => 0.5 });
  assert.equal(first.offline, true);
  let items = await outbox.list();
  assert.equal(items.length, events.length);
  assert.ok(items.every((i) => i.status === "pending" && i.attempts === 1 && i.nextAttemptAt === t + 2000));

  // Too early: backoff holds the items back (handler is never called).
  let called = 0;
  await drainOutbox(outbox, { scoring_event: async () => { called++; return { results: [] }; } }, { now: t + 100 });
  assert.equal(called, 0);

  // Connectivity returns: wake() clears backoff, the whole batch goes out in order.
  await outbox.wake();
  const server = fakeServer();
  const summary = await drainOutbox(outbox, { scoring_event: server.handler }, { now: t + 100 });
  assert.equal(summary.applied, events.length);
  assert.equal((await outbox.list()).length, 0);
  assert.deepEqual(server.log.map((e) => e.clientId), events.map((e) => e.clientId));
});

test("a lost response then a retry is idempotent (no double counting)", async () => {
  const outbox = createOutbox(createMemoryStore());
  const events = scorer().slice(0, 6);
  for (const e of events) await outbox.enqueue({ kind: "scoring_event", scope: "m1", payload: e, clientId: e.clientId });
  const server = fakeServer();
  // The server applies everything but the response is lost (network error).
  await server.handler("m1", await outbox.list());
  const lost = async (scope, items) => { await server.handler(scope, items); throw new Error("timeout"); };
  await drainOutbox(outbox, { scoring_event: lost });
  await outbox.wake();
  const summary = await drainOutbox(outbox, { scoring_event: server.handler });
  assert.equal(summary.duplicate, events.length);
  assert.equal(server.log.length, events.length);
  assert.equal((await outbox.list()).length, 0);
});

test("a rejected event is held as failed, never dropped; later events stay queued; retry/discard work", async () => {
  const outbox = createOutbox(createMemoryStore());
  const events = scorer().slice(0, 4);
  const bad = { ...events[2], seq: 99, clientId: "bad" }; // gap in sequence
  const queue = [events[0], events[1], bad, { ...events[3], seq: 4, clientId: "after" }];
  for (const e of queue) await outbox.enqueue({ kind: "scoring_event", scope: "m1", payload: e, clientId: e.clientId });
  const server = fakeServer();

  const s1 = await drainOutbox(outbox, { scoring_event: server.handler });
  assert.equal(s1.applied, 2);
  assert.equal(s1.failed, 1);
  const left = await outbox.list();
  assert.deepEqual(left.map((i) => [i.id, i.status]), [["bad", "failed"], ["after", "pending"]]);
  assert.match(left[0].lastError, /out of sync/);

  // A failed item blocks its scope: no automatic retries, nothing sent.
  let called = 0;
  await drainOutbox(outbox, { scoring_event: async () => { called++; return { results: [] }; } });
  assert.equal(called, 0);

  // A person discards the failed one; the rest flows again.
  await outbox.remove("bad");
  const s2 = await drainOutbox(outbox, { scoring_event: server.handler });
  assert.equal(s2.applied, 0); // "after" has seq 4 but log is at 2 -> rejected, still kept
  assert.equal(s2.failed, 1);
  assert.equal((await outbox.list()).length, 1);
});

test("HTTP 4xx is not a network error; 5xx/408/429/no-response are", () => {
  assert.equal(isNetworkError(new Error("x")), true);
  assert.equal(isNetworkError({ response: { status: 503 } }), true);
  assert.equal(isNetworkError({ response: { status: 429 } }), true);
  assert.equal(isNetworkError({ response: { status: 400 } }), false);
  assert.equal(isNetworkError({ response: { status: 409 } }), false);
});

test("reconciliation: the offline client log and the server log give the identical scorecard", async () => {
  const events = scorer();
  const clientView = summarize(replay(config, events.map(({ clientId, seq, ...e }) => e)));

  const outbox = createOutbox(createMemoryStore());
  for (const e of events) await outbox.enqueue({ kind: "scoring_event", scope: "m1", payload: e, clientId: e.clientId });
  const server = fakeServer();
  await drainOutbox(outbox, { scoring_event: server.handler });
  const serverView = summarize(replay(config, server.log.map(({ clientId, seq, ...e }) => e)));
  assert.deepEqual(serverView, clientView);
  assert.equal(server.log.length, events.length);
});

test("an event the engine rejects is reported, not applied (client check mirrors server)", () => {
  assert.throws(() => replay(config, [{ type: "ball", runs: 1 }]), ScoringError);
});

test("attendance merge: last write wins per player, stale offline writes lose", () => {
  const now = 10_000_000;
  const existing = [
    { player: "p1", status: "Absent", clientTimestamp: 9_000_000 },
    { player: "p2", status: "Present", clientTimestamp: 5_000_000 },
  ];
  const r = mergeAttendanceEntries(existing, [
    { player: "p1", status: "Present", clientTimestamp: 8_000_000 }, // older than stored -> ignored
    { player: "p2", status: "Late", clientTimestamp: 6_000_000 },    // newer -> wins
    { player: "p3", status: "Present", clientTimestamp: 1 },         // new player
    { player: "p4", status: "Bogus", clientTimestamp: now },         // invalid
  ], { now, userId: "u1" });
  const by = Object.fromEntries(r.entries.map((e) => [String(e.player), e]));
  assert.equal(by.p1.status, "Absent");
  assert.equal(by.p2.status, "Late");
  assert.equal(by.p2.updatedBy, "u1");
  assert.equal(by.p2.updatedAt.getTime(), now);
  assert.equal(by.p3.status, "Present");
  assert.equal(by.p4, undefined);
  assert.deepEqual(r.ignored.map((i) => i.reason).sort(), ["invalid", "stale"]);

  // Replaying the same save changes nothing (idempotent).
  const again = mergeAttendanceEntries(r.entries, [{ player: "p2", status: "Late", clientTimestamp: 6_000_000 }], { now: now + 1, userId: "u2" });
  assert.equal(again.entries.find((e) => String(e.player) === "p2").status, "Late");
});

test("attendance: a device clock far in the future cannot win forever", () => {
  const now = 1_000_000;
  assert.equal(effectiveTimestamp(now + 10 * 24 * 3600 * 1000, now), now + 5 * 60 * 1000);
  assert.equal(effectiveTimestamp(undefined, now), now);
});

test("read cache only covers whitelisted GET lists", () => {
  assert.equal(shouldCache({ method: "get", url: "/players" }), true);
  assert.equal(shouldCache({ method: "get", url: "/tournaments/abc" }), true);
  assert.equal(shouldCache({ method: "post", url: "/players" }), false);
  assert.equal(shouldCache({ method: "get", url: "/auth/me" }), false);
  assert.equal(cacheKey({ url: "/matches", params: { a: 1 } }), 'GET /matches{"a":1}');
});
