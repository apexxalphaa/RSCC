import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppShell, MobileNav } from "../components/AppShell";
import useAsync from "../hooks/useAsync";
import { scoringService, teamsService } from "../services/api";
import { Notice, Panel, inputClass, primaryButton } from "../components/tournaments/shared";

const blank = { mode: "new", teamId: "", name: "", players: "" };
const count = (text) => new Set(text.split(/[\n,]+/).map((s) => s.trim().toLowerCase()).filter((s) => s.length > 1)).size;

function Side({ title, value, onChange, teams }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const existing = value.mode === "existing";
  return (
    <Panel>
      <h2 className="text-lg font-black">{title}</h2>
      <div role="radiogroup" aria-label={`${title} source`} className="mt-3 grid grid-cols-2 gap-2">
        {[["new", "New team"], ["existing", "Existing team"]].map(([mode, label]) => (
          <button type="button" key={mode} role="radio" aria-checked={value.mode === mode} onClick={() => set({ mode })}
            className={`rounded-xl border px-3 py-2 text-sm font-bold ${value.mode === mode ? "border-rscc-blue bg-blue-50 text-rscc-blue" : "border-slate-200 text-slate-600"}`}>{label}</button>
        ))}
      </div>
      {existing ? (
        <label className="mt-4 block text-sm font-bold text-slate-700">Team
          <select value={value.teamId} onChange={(e) => set({ teamId: e.target.value })} className={`${inputClass} mt-1.5 font-normal`}>
            <option value="">Select a team…</option>
            {teams.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
          </select>
        </label>
      ) : (
        <label className="mt-4 block text-sm font-bold text-slate-700">Team name
          <input value={value.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Sambalpur Strikers" maxLength={60} className={`${inputClass} mt-1.5 font-normal`} />
        </label>
      )}
      <label className="mt-4 block text-sm font-bold text-slate-700">
        {existing ? "Extra players (optional)" : "Players"} <span className="font-normal text-slate-400">one per line or comma separated · {count(value.players)} added</span>
        <textarea value={value.players} onChange={(e) => set({ players: e.target.value })} rows={6} placeholder={"Rohan Das\nAman Patel\n…"} className={`${inputClass} mt-1.5 font-normal`} />
      </label>
      <p className="mt-2 text-xs text-slate-400">No registration needed. You can add more players on the next screen before choosing the XI.</p>
    </Panel>
  );
}

export default function QuickMatch() {
  const navigate = useNavigate();
  const teams = useAsync(() => teamsService.list().then((r) => r.data.teams || []), []);
  const [home, setHome] = useState(blank);
  const [away, setAway] = useState(blank);
  const [overs, setOvers] = useState(20);
  const [venue, setVenue] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const side = (s) => (s.mode === "existing" ? { teamId: s.teamId, players: s.players } : { name: s.name, players: s.players });
  const ready = (s) => (s.mode === "existing" ? Boolean(s.teamId) : s.name.trim().length > 1);
  const valid = ready(home) && ready(away) && overs >= 1 && overs <= 50;

  const submit = async (event) => {
    event.preventDefault();
    setError(""); setSaving(true);
    try {
      const { data } = await scoringService.quickMatch({ home: side(home), away: side(away), overs: Number(overs), venue });
      navigate(`/matches/${data.matchId}/score`);
    } catch (e) {
      setError(e?.response?.data?.message || "Could not create the match");
      setSaving(false);
    }
  };

  return (
    <AppShell title="Quick match" eyebrow="Score a single match">
      <form onSubmit={submit} className="space-y-5 pb-24 lg:pb-0">
        <p className="max-w-2xl text-sm text-slate-500">
          Start scoring a one-off match in under a minute: type the teams and players, then choose the toss and playing XI on the next screen.
          Nothing needs to be registered first, and the match is not part of any tournament.
        </p>
        <div className="grid gap-5 lg:grid-cols-2">
          <Side title="Home team" value={home} onChange={setHome} teams={teams.data || []} />
          <Side title="Away team" value={away} onChange={setAway} teams={teams.data || []} />
        </div>
        <Panel>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-bold text-slate-700">Overs per side
              <input type="number" min={1} max={50} value={overs} onChange={(e) => setOvers(e.target.value)} className={`${inputClass} mt-1.5 font-normal`} />
            </label>
            <label className="text-sm font-bold text-slate-700">Ground (optional)
              <input value={venue} onChange={(e) => setVenue(e.target.value)} maxLength={120} className={`${inputClass} mt-1.5 font-normal`} />
            </label>
          </div>
        </Panel>
        {error && <Notice tone="red">{error}</Notice>}
        <div className="flex justify-end"><button disabled={!valid || saving} className={primaryButton}>{saving ? "Creating…" : "Continue to toss and XI"}</button></div>
      </form>
      <MobileNav />
    </AppShell>
  );
}
