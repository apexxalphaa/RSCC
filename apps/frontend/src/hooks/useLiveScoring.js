import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { scoringService } from "../services/api";
import { summarize, tryReplay } from "../utils/cricketEngine";
import { enqueue, outbox, onScoringView, saveSnapshot, loadSnapshot, subscribeStatus, getStatus, retryFailed, discardItems } from "../offline/manager";

const uuid = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`);

/*
 * The match is: the confirmed server log + the events waiting in the offline
 * outbox (persisted in IndexedDB, so a reload or a dead connection loses
 * nothing). The outbox is the source of truth for what is unsent; this hook
 * mirrors it into state and shows the optimistic result instantly.
 *
 * `held` = events the server REFUSED. They are kept (never dropped) until a
 * person retries or discards them; while any are held, scoring is paused.
 */
const initial = {
  loading: true, error: "", view: null, confirmed: [], pending: [], held: [],
  stale: false, savedAt: null, notice: "",
};

function reducer(state, action) {
  switch (action.type) {
    case "LOAD_OK":
      return { ...state, loading: false, error: "", view: action.view, confirmed: action.view.events, stale: Boolean(action.stale), savedAt: action.savedAt ?? null, notice: action.stale ? state.notice : "" };
    case "LOAD_FAIL":
      return { ...state, loading: false, error: state.view ? "" : action.message, notice: state.view ? action.message : "" };
    case "QUEUE":
      return { ...state, pending: action.pending, held: action.held };
    case "NOTICE":
      return { ...state, notice: action.message };
    case "CLEAR_NOTICE":
      return { ...state, notice: "" };
    default:
      return state;
  }
}

export default function useLiveScoring(matchId, { poll = false } = {}) {
  const [state, dispatch] = useReducer(reducer, initial);
  const latest = useRef(state);
  latest.current = state;
  const key = String(matchId);

  const refreshQueue = useCallback(async () => {
    const items = await outbox.list({ kind: "scoring_event", scope: key });
    const seen = new Set(latest.current.confirmed.map((e) => e.clientId));
    dispatch({
      type: "QUEUE",
      pending: items.filter((i) => i.status === "pending" && !seen.has(i.id)).map((i) => i.payload),
      held: items.filter((i) => i.status === "failed"),
    });
  }, [key]);

  const load = useCallback(async () => {
    try {
      const { data } = await scoringService.get(matchId);
      dispatch({ type: "LOAD_OK", view: data });
      saveSnapshot(`scoring:${key}`, data);
      await refreshQueue();
      return data;
    } catch (e) {
      if (!e?.response) {
        // Offline: fall back to the last copy of this match saved on the device.
        const snap = await loadSnapshot(`scoring:${key}`);
        if (snap) {
          dispatch({ type: "LOAD_OK", view: snap.value, stale: true, savedAt: snap.savedAt });
          await refreshQueue();
          return snap.value;
        }
      }
      dispatch({ type: "LOAD_FAIL", message: e?.response?.data?.message || "Unable to load the match. You appear to be offline." });
      return null;
    }
  }, [matchId, key, refreshQueue]);

  useEffect(() => { load(); }, [load]);

  // The sync manager publishes the server's view after each batch; follow the outbox.
  useEffect(() => {
    const offView = onScoringView((id, view) => {
      if (String(id) !== key) return;
      dispatch({ type: "LOAD_OK", view });
      saveSnapshot(`scoring:${key}`, view);
    });
    const offQueue = outbox.subscribe(refreshQueue);
    return () => { offView(); offQueue(); };
  }, [key, refreshQueue]);

  // A refused event means the server log moved: pull the truth once.
  const heldCount = state.held.length;
  useEffect(() => {
    if (heldCount) {
      dispatch({ type: "NOTICE", message: "Some entries were refused by the server and are held for review. Open the sync panel to retry or discard them." });
      load();
    }
  }, [heldCount, load]);

  // Spectators poll while the match is live; never while there are unsent events.
  const live = state.view?.match?.status === "Live";
  useEffect(() => {
    if (!poll || !live) return undefined;
    const timer = setInterval(() => {
      if (!latest.current.pending.length && getStatus().online) load();
    }, 5000);
    return () => clearInterval(timer);
  }, [poll, live, load]);

  // While held entries exist the scorer works from the server's truth only.
  const visiblePending = state.held.length ? [] : state.pending;
  const events = useMemo(() => [...state.confirmed, ...visiblePending], [state.confirmed, visiblePending]);

  const game = useMemo(() => {
    const config = state.view?.config;
    if (!config) return { engine: null, summary: null, error: "" };
    const { state: engine, error } = tryReplay(config, events);
    return { engine, summary: engine ? summarize(engine) : null, error: error || "" };
  }, [state.view?.config, events]);

  /** Validate locally, apply instantly, queue durably, sync in the background. */
  const send = useCallback((type, payload = {}) => {
    const { view, confirmed, pending, held } = latest.current;
    const config = view?.config;
    if (!config) return { ok: false, error: "Match setup is not complete" };
    if (held.length) return { ok: false, error: "Resolve the held entries first (retry or discard)" };

    const all = [...confirmed, ...pending];
    const event = { type, clientId: uuid(), seq: all.length + 1, ...payload };
    const check = tryReplay(config, [...all, event]);
    if (check.error) return { ok: false, error: check.error };

    // Optimistic: show it now; the durable write happens right behind it.
    latest.current = { ...latest.current, pending: [...pending, event] };
    dispatch({ type: "QUEUE", pending: [...pending, event], held });
    enqueue({ kind: "scoring_event", scope: key, payload: event, clientId: event.clientId }).catch(() => {
      dispatch({ type: "NOTICE", message: "This device could not save the entry offline. Check browser storage." });
    });
    return { ok: true };
  }, [key]);

  const retry = useCallback(async () => {
    dispatch({ type: "CLEAR_NOTICE" });
    await retryFailed({ scope: key });
  }, [key]);

  const discardHeld = useCallback(async () => {
    await discardItems(latest.current.held.map((i) => i.id));
    await refreshQueue();
    dispatch({ type: "CLEAR_NOTICE" });
    await load();
  }, [refreshQueue, load]);

  const saveSetup = useCallback(async (payload) => {
    const { data } = await scoringService.setup(matchId, payload);
    dispatch({ type: "LOAD_OK", view: data });
  }, [matchId]);

  const addPlayers = useCallback(async (side, names) => {
    const { data } = await scoringService.addPlayers(matchId, side, names);
    dispatch({ type: "LOAD_OK", view: data });
    return data;
  }, [matchId]);

  // Kept for the existing UI: idle | sending | failed (failed = needs a person).
  const sync = state.held.length ? "failed" : state.pending.length ? "sending" : "idle";

  return {
    ...state, sync, pending: visiblePending, events, engine: game.engine, summary: game.summary, replayError: game.error,
    send, retry, discardHeld, reload: load, saveSetup, addPlayers, dismissNotice: () => dispatch({ type: "CLEAR_NOTICE" }),
  };
}
