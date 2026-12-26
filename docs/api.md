# API (prefix `/api/v1`)

All routes need `Authorization: Bearer <token>` unless noted. Errors: `{ success:false, message }`.

## Scoring
| Method | Path | Notes |
|--------|------|-------|
| GET | `/scoring/:matchId` | view: match, config, events, lastSeq, players, squads, summary |
| PUT | `/scoring/:matchId/setup` | admin/coach. toss, decision, `homeXI`, `awayXI` |
| POST | `/scoring/:matchId/events` | admin/coach. `{type, clientId, seq?, ...payload}`. 201 applied, 200 duplicate, 409 wrong `seq` (`expectedSeq`), 400 illegal per rules |
| POST | `/scoring/:matchId/events/batch` | admin/coach. `{events:[...]}` max 200, ordered. Response `results[]` each `applied|duplicate|rejected|skipped`; stops at first rejection |

## Tournaments
`GET/POST /tournaments`, `GET/PUT/DELETE /tournaments/:id`, `GET /:id/points-table`, `POST /:id/fixtures`,
`POST /:id/knockouts`, `PUT /:id/matches/:matchId/result` (hand entry, or tie-break winner for scored matches).

## Attendance
`POST /attendance` `{sessionDate, sessionName?, entries:[{player, status, clientTimestamp?}]}`: per-player last-write-wins.
Response includes `applied` and `ignored` (`stale|invalid`). `GET /attendance`, `GET /attendance/:date`.

## Statistics (any member)
`GET /stats/players[?tournament=]`, `GET /stats/players/:playerId[?tournament=]`.

## Analytics
`GET /analytics/matches[?tournament=]`, `GET /analytics/matches/:matchId`, `GET /analytics/teams[?tournament=]` (members);
`GET /analytics/attendance[?from=&to=]` (admin/coach).

Other modules (auth, players, teams, matches, match-setup, events, announcements, notifications,
equipment, coaches, fees, reports, site content) follow the same conventions.
