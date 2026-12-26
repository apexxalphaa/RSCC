import * as service from "../services/tournament.service.js";

// Thin handlers: parse the request, call the service, shape the response.
// Errors carry a statusCode and flow to the shared error handler.
const handle = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

export const createTournament = handle(async (req, res) => {
  const tournament = await service.createTournament(req.body, req.user._id);
  res.status(201).json({ success: true, tournament });
});

export const getTournaments = handle(async (req, res) => {
  const tournaments = await service.listTournaments({ status: req.query.status });
  res.json({ success: true, tournaments });
});

export const getTournamentById = handle(async (req, res) => {
  res.json({ success: true, ...(await service.getTournamentDetail(req.params.id)) });
});

export const updateTournament = handle(async (req, res) => {
  const tournament = await service.updateTournament(req.params.id, req.body);
  res.json({ success: true, tournament });
});

export const deleteTournament = handle(async (req, res) => {
  await service.deleteTournament(req.params.id);
  res.json({ success: true, message: "Tournament deleted" });
});

export const generateFixtures = handle(async (req, res) => {
  const fixtures = await service.generateFixtures(req.params.id, req.user._id);
  res.status(201).json({ success: true, fixtures });
});

export const generateKnockouts = handle(async (req, res) => {
  const knockouts = await service.generateKnockouts(req.params.id, req.user._id);
  res.status(201).json({ success: true, knockouts });
});

export const getPointsTable = handle(async (req, res) => {
  res.json({ success: true, pointsTable: await service.getPointsTable(req.params.id) });
});

export const recordResult = handle(async (req, res) => {
  const match = await service.recordResult(req.params.id, req.params.matchId, req.body, req.user._id);
  res.json({ success: true, match });
});
