# RSCC: Rising Star Cricket Club

Cricket academy management platform: players, teams, attendance, fees, tournaments,
ball-by-ball scoring that works offline, player statistics and analytics.

| Part | Stack |
|------|-------|
| `apps/frontend` | React 19, Vite 7, Tailwind 4, React Router 7, Axios |
| `apps/backend` | Express 5, Mongoose 8 (MongoDB), JWT auth |
| `shared/cricket/engine.js` | The one cricket rules engine, used by client and server |
| `docs/` | Architecture, API, deployment |

## Run locally

```bash
# backend (needs a MongoDB; copy .env.example to apps/backend/.env and fill it in)
cd apps/backend && npm install && npm run dev

# frontend
cd apps/frontend && npm install && npm run dev      # http://localhost:5173
```

Frontend env: `VITE_API_URL` (defaults to `http://localhost:5000/api/v1`).

## Test

```bash
cd apps/backend && npm test        # rules engine, tournaments, stats, analytics, offline sync
cd apps/frontend && npm run build
```

After editing `shared/cricket/engine.js`, run `node scripts/sync-cricket-engine.mjs`.
It copies the engine into the backend and frontend; a test fails if the copies drift.

## Principles

- **Ball events are append-only.** A match is an ordered list of events; totals, scorecards,
  results, points tables, statistics and analytics are all *derived* by replaying it. Undo is a new event.
- **Sync is idempotent.** Every event has a client UUID and a per-match sequence number.
  Retrying is always safe; a gap or reorder is refused with the expected sequence.
- **No fake data.** Figures with no basis show "—", never a made-up zero.
- Backend layering: Route → Controller → Service → Model.

## Features

- **Tournaments:** round robin, knockouts (2/4/8 teams), points table with NRR, results auto-filled from scoring.
- **Live scoring:** toss and XI setup, full dismissal and extras rules, undo, spectator match centre.
- **Offline:** service worker caches the app shell; scoring events and attendance are queued in IndexedDB,
  retried with exponential backoff, with a visible sync status and review/retry/discard for refused items.
- **Statistics:** batting, bowling and fielding per player, leaderboards, match log.
- **Analytics:** run progression, phases, scoring mix, partnerships, team records, head to head, attendance trends.

Not supported by the scoring engine (documented limits): super overs, retired batters,
penalty runs, DLS, substitute fielders.

See `docs/architecture.md`, `docs/api.md` and `docs/deployment.md`.
