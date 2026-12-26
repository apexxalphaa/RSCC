import * as service from "../services/analytics.service.js";

const handle = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

export const listMatches = handle(async (req, res) => {
  res.json({ success: true, matches: await service.listAnalyzableMatches({ tournament: req.query.tournament }) });
});
export const matchDetail = handle(async (req, res) => {
  res.json({ success: true, ...(await service.getMatchAnalytics(req.params.matchId)) });
});
export const teams = handle(async (req, res) => {
  res.json({ success: true, ...(await service.getTeamAnalytics({ tournament: req.query.tournament })) });
});
export const attendance = handle(async (req, res) => {
  res.json({ success: true, ...(await service.getAttendanceAnalytics({ from: req.query.from, to: req.query.to })) });
});
