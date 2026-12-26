# Deployment

## Backend (Node 20+)
Environment:

| Variable | Required | Notes |
|----------|----------|-------|
| `NODE_ENV` | yes | `production` |
| `MONGODB_URI` | yes | |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | yes | 16+ random chars each; server exits otherwise |
| `CLIENT_URL` | yes | frontend origin(s), comma separated; no dev origin is allowed in production |
| `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD` | first run | 8+ chars; no default in production |
| `PORT`, `HOST` | no | defaults 5000, 0.0.0.0 |

Start: `node server.js` (`npm start`). Health check: `GET /health`.

## Frontend (Vercel)
Set `VITE_API_URL` to the backend `/api/v1` URL. Build: `npm run build` in `apps/frontend`; output `dist`.
`vercel.json` rewrites all paths to `index.html` and serves `/sw.js` with `no-cache` so service-worker updates roll out.
The service worker and PWA manifest are active only in production builds.

## CI
`.github/workflows/ci.yml`: frontend build; backend syntax check and `npm test`.

## Checklist before go-live
- Rotate any secret that has ever been in a repository, chat or `.env` shared outside the team (JWT secrets, DB password, admin password).
- Use a MongoDB user limited to the application database.
- Confirm `CLIENT_URL` matches the deployed frontend exactly.
