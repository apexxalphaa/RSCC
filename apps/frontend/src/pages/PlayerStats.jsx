import { Link, useParams } from "react-router-dom";
import { AppShell, MobileNav } from "../components/AppShell";
import PlayerStatsPanel from "../components/stats/PlayerStatsPanel";
import useAsync from "../hooks/useAsync";
import { statsService } from "../services/api";
import { Notice, Skeleton } from "../components/tournaments/shared";

export default function PlayerStats() {
  const { id } = useParams();
  const { loading, error, data } = useAsync(() => statsService.player(id).then((r) => r.data), [id]);
  return (
    <AppShell title={data?.player?.name || "Player statistics"} eyebrow="Player statistics">
      <div className="space-y-5 pb-20 lg:pb-0">
        <Link to="/statistics" className="text-sm font-bold text-rscc-blue">← All statistics</Link>
        {loading ? <Skeleton className="h-64" /> : error ? <Notice tone="red">{error}</Notice> : (
          <>
            <p className="text-sm text-slate-500">{[data.player.role, data.player.jersey != null ? `#${data.player.jersey}` : ""].filter(Boolean).join(" · ")}</p>
            <PlayerStatsPanel data={data} />
          </>
        )}
      </div>
      <MobileNav />
    </AppShell>
  );
}
