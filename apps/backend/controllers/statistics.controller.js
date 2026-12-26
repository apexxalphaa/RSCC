import * as service from "../services/statistics.service.js";

const handle = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

export const getPlayerStats = handle(async (req, res) => {
  res.json({ success: true, ...(await service.getPlayerStats({ tournament: req.query.tournament })) });
});

export const getPlayerProfile = handle(async (req, res) => {
  res.json({ success: true, ...(await service.getPlayerProfile(req.params.playerId, { tournament: req.query.tournament })) });
});
