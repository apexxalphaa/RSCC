import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import ErrorBoundary from "./components/ErrorBoundary";
const QuickMatch = lazy(() => import("./pages/QuickMatch"));
const Statistics = lazy(() => import("./pages/Statistics"));
const Analytics = lazy(() => import("./pages/Analytics"));
const PlayerStats = lazy(() => import("./pages/PlayerStats"));
const PublicCoaches = lazy(() => import("./pages/PublicCoaches"));
const SiteContent = lazy(() => import("./pages/SiteContent"));
const LiveScoring = lazy(() => import("./pages/LiveScoring"));
const MatchCentre = lazy(() => import("./pages/MatchCentre"));
const Tournaments = lazy(() => import("./pages/Tournaments"));
const TournamentDetail = lazy(() => import("./pages/TournamentDetail"));
import {
  Announcements, Attendance, Auth, Calendar, Coaches, Dashboard, Equipment,
  Events, Fees, Forgot, FutureModule, Landing, Matches,
  Notifications, PlayerProfile, Players, Profile, Reports, Settings, Teams
} from "./pages/AppPages";

const role = () => {
  try {
    const user = JSON.parse(localStorage.getItem("user") || "null");
    return user?.role === "viewer" ? "player" : user?.role || null;
  } catch {
    return null;
  }
};

export function ProtectedRoute({ children, roles }) {
  const token = localStorage.getItem("accessToken");
  const currentRole = role();

  if (!token || !currentRole) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(currentRole)) return <Navigate to="/dashboard" replace />;

  return children;
}

const guard = (element, roles) => (
  <ProtectedRoute roles={roles}>{element}</ProtectedRoute>
);

const ADMIN = ["admin"];
const ADMIN_COACH = ["admin", "coach"];
const MEMBER = ["admin", "coach", "player"];

const PageLoading = () => (
  <div role="status" aria-live="polite" className="grid min-h-screen place-items-center bg-slate-50 text-sm font-semibold text-slate-400">Loading…</div>
);

export default function App() {
  return (
    <ErrorBoundary>
    <Suspense fallback={<PageLoading />}>
    <Routes>
      {/* Public / guest experience */}
      <Route path="/" element={<Landing />} />
      <Route path="/about" element={<Landing />} />
      <Route path="/public-coaches" element={<PublicCoaches />} />
      <Route path="/login" element={<Auth />} />
      <Route path="/register" element={<Auth mode="Create account" />} />
      <Route path="/forgot-password" element={<Forgot />} />
      <Route path="/reset-password" element={<Forgot reset />} />

      {/* Authenticated academy */}
      <Route path="/dashboard" element={guard(<Dashboard />, MEMBER)} />

      <Route path="/players" element={guard(<Players />, ADMIN_COACH)} />
      <Route path="/players/:id" element={guard(<PlayerProfile />, ADMIN_COACH)} />

      <Route path="/coaches" element={guard(<Coaches />, ADMIN_COACH)} />
      <Route path="/attendance" element={guard(<Attendance />, ADMIN_COACH)} />

      <Route path="/matches" element={guard(<Matches />, MEMBER)} />
      <Route path="/matches/:id" element={guard(<MatchCentre />, MEMBER)} />
      <Route path="/matches/:id/score" element={guard(<LiveScoring />, ADMIN_COACH)} />

      <Route path="/teams" element={guard(<Teams />, MEMBER)} />
      <Route path="/teams/:id" element={guard(<Teams />, MEMBER)} />

      <Route path="/events" element={guard(<Events />, MEMBER)} />
      <Route path="/announcements" element={guard(<Announcements />, MEMBER)} />
      <Route path="/notifications" element={guard(<Notifications />, MEMBER)} />

      <Route path="/equipment" element={guard(<Equipment />, ADMIN_COACH)} />
      <Route path="/fees" element={guard(<Fees />, MEMBER)} />
      <Route path="/calendar" element={guard(<Calendar />, MEMBER)} />
      <Route path="/reports" element={guard(<Reports />, ADMIN_COACH)} />
      <Route path="/site-content" element={guard(<SiteContent />, ADMIN_COACH)} />

      <Route path="/matches/quick" element={guard(<QuickMatch />, ADMIN_COACH)} />
      <Route path="/tournaments" element={guard(<Tournaments />, MEMBER)} />
      <Route path="/tournaments/:id" element={guard(<TournamentDetail />, MEMBER)} />
      <Route path="/tournament" element={<Navigate to="/tournaments" replace />} />

      {/* Intentionally deferred modules */}
      <Route path="/statistics" element={guard(<Statistics />, MEMBER)} />
      <Route path="/statistics/players/:id" element={guard(<PlayerStats />, MEMBER)} />
      <Route path="/live-scoring" element={<Navigate to="/matches" replace />} />
      <Route path="/offline-scoring" element={<Navigate to="/matches" replace />} />
      <Route path="/analytics" element={guard(<Analytics />, MEMBER)} />

      <Route path="/profile" element={guard(<Profile />, MEMBER)} />
      <Route path="/settings" element={guard(<Settings />, MEMBER)} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
    </ErrorBoundary>
  );
}
