import * as service from "../services/scoring.service.js";
import * as quick from "../services/quickMatch.service.js";

const handle = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

export const getScoring = handle(async (req, res) => {
  res.json({ success: true, ...(await service.getScoringView(req.params.matchId)) });
});

export const saveSetup = handle(async (req, res) => {
  res.json({ success: true, ...(await service.saveSetup(req.params.matchId, req.body)) });
});

export const addEvent = handle(async (req, res) => {
  const result = await service.appendEvent(req.params.matchId, req.body, req.user._id);
  res.status(result.duplicate ? 200 : 201).json({ success: true, ...result });
});

export const addEventBatch = handle(async (req, res) => {
  res.json({ success: true, ...(await service.appendBatch(req.params.matchId, req.body?.events, req.user._id)) });
});

export const createQuickMatch = handle(async (req, res) => {
  const { match } = await quick.createQuickMatch(req.body, req.user._id);
  res.status(201).json({ success: true, matchId: String(match._id) });
});

export const addPlayers = handle(async (req, res) => {
  await quick.addMatchPlayers(req.params.matchId, req.body?.side, req.body?.names, req.user._id);
  res.status(201).json({ success: true, ...(await service.getScoringView(req.params.matchId)) });
});
