import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api/v1";

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("accessToken");
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshPromise = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error?.response?.status;
    const isRefreshRequest = original?.url?.includes("/auth/refresh");

    if (status !== 401 || !original || original._retry || isRefreshRequest) {
      return Promise.reject(error);
    }

    const refreshToken = localStorage.getItem("refreshToken");
    if (!refreshToken) {
      return Promise.reject(error);
    }

    original._retry = true;

    try {
      if (!refreshPromise) {
        refreshPromise = axios
          .post(`${API_BASE_URL}/auth/refresh`, { refreshToken }, { withCredentials: true })
          .then((response) => {
            const nextAccessToken = response.data.accessToken;
            const nextRefreshToken = response.data.refreshToken;
            localStorage.setItem("accessToken", nextAccessToken);
            if (nextRefreshToken) localStorage.setItem("refreshToken", nextRefreshToken);
            return nextAccessToken;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }

      const nextAccessToken = await refreshPromise;
      original.headers = original.headers || {};
      original.headers.Authorization = `Bearer ${nextAccessToken}`;
      return api(original);
    } catch (refreshError) {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      localStorage.removeItem("user");
      return Promise.reject(refreshError);
    }
  }
);

export const authService = {
  login: (payload) => api.post("/auth/login", payload),
  register: (payload) => api.post("/auth/register", payload),
  logout: (payload) => api.post("/auth/logout", payload),
  refresh: (refreshToken) => api.post("/auth/refresh", { refreshToken }),
  me: () => api.get("/auth/me"),
  updateMe: (payload) => api.put("/auth/me", payload),
  forgotPassword: (payload) => api.post("/auth/forgot-password", payload),
  resetPassword: (payload) => api.post("/auth/reset-password", payload),
  academyUsers: () => api.get("/auth/users"),
  pendingMembers: () => api.get("/auth/pending"),
  approveMember: (id) => api.patch(`/auth/pending/${id}/approve`),
  rejectMember: (id) => api.patch(`/auth/pending/${id}/reject`),
  setRole: (id, role) => api.patch(`/auth/users/${id}/role`, { role }),
};

export const playersService = {
  list: () => api.get("/players"),
  create: (payload) => api.post("/players", payload),
  get: (id) => api.get(`/players/${id}`),
  update: (id, payload) => api.put(`/players/${id}`, payload),
  remove: (id) => api.delete(`/players/${id}`),
};

export const teamsService = {
  list: () => api.get("/teams"),
  get: (id) => api.get(`/teams/${id}`),
  create: (payload) => api.post("/teams", payload),
  update: (id, payload) => api.put(`/teams/${id}`, payload),
  remove: (id) => api.delete(`/teams/${id}`),
};

export const matchesService = {
  list: () => api.get("/matches"),
  create: (payload) => api.post("/matches", payload),
  get: (id) => api.get(`/matches/${id}`),
};

export const tournamentsService = {
  list: (status) => api.get("/tournaments", { params: status ? { status } : {} }),
  get: (id) => api.get(`/tournaments/${id}`),
  create: (payload) => api.post("/tournaments", payload),
  update: (id, payload) => api.put(`/tournaments/${id}`, payload),
  remove: (id) => api.delete(`/tournaments/${id}`),
  generateFixtures: (id) => api.post(`/tournaments/${id}/fixtures`),
  generateKnockouts: (id) => api.post(`/tournaments/${id}/knockouts`),
  recordResult: (id, matchId, payload) => api.put(`/tournaments/${id}/matches/${matchId}/result`, payload),
};

export const scoringService = {
  get: (matchId) => api.get(`/scoring/${matchId}`),
  setup: (matchId, payload) => api.put(`/scoring/${matchId}/setup`, payload),
  addEvent: (matchId, event) => api.post(`/scoring/${matchId}/events`, event),
  quickMatch: (payload) => api.post("/scoring/quick-match", payload),
  addPlayers: (matchId, side, names) => api.post(`/scoring/${matchId}/players`, { side, names }),
  addBatch: (matchId, events) => api.post(`/scoring/${matchId}/events/batch`, { events }),
};

export const statsService = {
  players: (tournament) => api.get("/stats/players", { params: tournament ? { tournament } : {} }),
  player: (id) => api.get(`/stats/players/${id}`),
};

export const analyticsService = {
  matches: (tournament) => api.get("/analytics/matches", { params: tournament ? { tournament } : {} }),
  match: (id) => api.get(`/analytics/matches/${id}`),
  teams: (tournament) => api.get("/analytics/teams", { params: tournament ? { tournament } : {} }),
  attendance: () => api.get("/analytics/attendance"),
};

export const attendanceService = {
  list: () => api.get("/attendance"),
  getByDate: (date) => api.get(`/attendance/${date}`),
  save: (payload) => api.post("/attendance", payload),
};

export const eventsService = { list: () => api.get("/events"), create: (payload) => api.post("/events", payload), update: (id, payload) => api.put(`/events/${id}`, payload), remove: (id) => api.delete(`/events/${id}`) };
export const announcementsService = { list: () => api.get("/announcements"), create: (payload) => api.post("/announcements", payload), update: (id, payload) => api.put(`/announcements/${id}`, payload), remove: (id) => api.delete(`/announcements/${id}`) };
export const equipmentService = { list: () => api.get("/equipment"), create: (payload) => api.post("/equipment", payload), update: (id, payload) => api.put(`/equipment/${id}`, payload), remove: (id) => api.delete(`/equipment/${id}`) };
export const notificationsService = { list: () => api.get("/notifications"), markRead: (id) => api.patch(`/notifications/${id}/read`), markAllRead: () => api.patch("/notifications/read-all") };
export const coachesService = { list: () => api.get("/coaches"), create: (payload) => api.post("/coaches", payload), update: (id,payload) => api.put(`/coaches/${id}`,payload), remove: id => api.delete(`/coaches/${id}`) };
export const feesService = { mine: () => api.get("/fees/me"), list: () => api.get("/fees"), create: payload => api.post("/fees",payload), update: (id,payload) => api.put(`/fees/${id}`,payload), remove: id => api.delete(`/fees/${id}`) };
export const reportsService = { academy: () => api.get("/reports/academy") };
export const publicContentService = {
  get: () => api.get("/public-content"),
  update: (payload) => api.put("/public-content", payload),
  uploadMedia: (file, title = "") => api.post("/public-content/media", file, {
    headers: {
      "Content-Type": file.type || "application/octet-stream",
      "X-Media-Filename": file.name || "rscc-media",
      "X-Media-Title": title,
    },
    maxContentLength: 16 * 1024 * 1024,
    maxBodyLength: 16 * 1024 * 1024,
  }),
  deleteMedia: (id) => api.delete(`/public-content/media/${id}`),
};

export default api;
