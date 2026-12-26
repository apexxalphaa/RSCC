# Architecture

## Layout
```
apps/backend    routes/ -> controllers/ -> services/ -> models/      (utils/ holds pure logic)
apps/frontend   pages/ components/ hooks/ services/api.js offline/
shared/cricket  engine.js (canonical rules engine)
```

## Event-sourced scoring
- `MatchEvent` rows: `{match, seq, clientId, type, payload}`. Unique indexes on `{match, seq}` and `{match, clientId}`.
- Types: `innings_start, ball, new_batter, bowler_change, end_innings, abandon, undo`.
- `utils/cricketEngine.js` replays a log into state (pure). The server validates every append by replaying;
  the client runs the same code to show results instantly.
- Match status, winner and tournament result are *consequences* of the log and recomputed after each write
  (`services/scoring.service.js`, `services/tournament.service.js#syncFromScoring`).

## Derived views (nothing stored)
| Module | Source |
|--------|--------|
| `utils/tournamentEngine.js` | fixtures, points table, NRR, knockout slots |
| `utils/playerStats.js` + `services/statistics.service.js` | per-player figures |
| `utils/analytics.js` + `services/analytics.service.js` | match, team, attendance analytics |
| `services/finishedMatches.js` | shared loader: completed, ball-scored matches replayed from their logs |

Matches with a hand-entered result (no ball data), unfinished, abandoned or no-result matches are excluded from stats and analytics.

## Offline (frontend/src/offline)
`store.js` (IndexedDB / memory) -> `outbox.js` (queue, backoff) -> `sync.js` (drain per scope, stop at first rejection)
-> `handlers.js` (API calls) -> `manager.js` (browser singleton, status, online/offline events).
`readCache.js` serves the last copy of whitelisted lists when the network is down and flags it as possibly outdated.
`public/sw.js` caches the app shell only; API data is never cached by the service worker.
Server side: `POST /scoring/:id/events/batch`; attendance merges per player, last write wins by client timestamp.

## Security notes
- Helmet, CORS limited to `CLIENT_URL` (comma separated; the Vite dev origin only outside production), auth rate limit.
- JWT access + refresh; the auth middleware also rejects non-active (suspended/pending) accounts on every request.
- Role checks via `authorize("admin", "coach")`; attendance analytics are staff-only.
- Server refuses to start without `JWT_SECRET` / `JWT_REFRESH_SECRET` (16+ chars).
