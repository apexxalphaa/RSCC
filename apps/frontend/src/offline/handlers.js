/** Maps outbox kinds to API calls. Pure of React; takes the services it needs. */
export function createHandlers({ scoringService, attendanceService, onScoringView }) {
  return {
    // One ordered batch per match. Server stops at the first rejection.
    scoring_event: async (matchId, items) => {
      const { data } = await scoringService.addBatch(matchId, items.map((i) => i.payload));
      onScoringView?.(matchId, data);
      return {
        results: data.results.map((r) => ({ id: r.clientId, status: r.status, message: r.message })),
      };
    },
    // One save per session date; per-player last-write-wins is decided by the server.
    attendance: async (_date, items) => {
      const results = [];
      for (const item of items) {
        try {
          await attendanceService.save(item.payload);
        } catch (error) {
          if (!results.length) throw error; // report what already succeeded; the rest is retried next run
          break;
        }
        results.push({ id: item.id, status: "applied" });
      }
      return { results };
    },
  };
}
