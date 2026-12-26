import { useState } from "react";
import { tournamentsService } from "../../services/api";
import { FORMAT_LABEL, Notice, inputClass, primaryButton, secondaryButton, Modal } from "./shared";

const initial = {
  name: "", season: "", format: "league_knockout", overs: 20, venue: "",
  startDate: "", endDate: "", legs: 1, qualifiers: 4, roundIntervalDays: 7, teams: [],
};

const Field = ({ label, children, hint }) => (
  <label className="block text-sm font-bold text-slate-700">
    {label}
    <div className="mt-1.5 font-normal">{children}</div>
    {hint && <span className="mt-1 block text-xs font-normal text-slate-400">{hint}</span>}
  </label>
);

export default function TournamentForm({ teams, onClose, onSaved }) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const toggleTeam = (id) =>
    set("teams", form.teams.includes(id) ? form.teams.filter((t) => t !== id) : [...form.teams, id]);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const payload = {
        ...form,
        overs: Number(form.overs),
        legs: Number(form.legs),
        qualifiers: Number(form.qualifiers),
        roundIntervalDays: Number(form.roundIntervalDays),
        startDate: form.startDate || undefined,
        endDate: form.endDate || undefined,
      };
      const response = await tournamentsService.create(payload);
      onSaved(response.data.tournament);
    } catch (e) {
      setError(e?.response?.data?.message || "Could not create the tournament");
      setSaving(false);
    }
  };

  const hasLeague = form.format !== "knockout";
  const hasKnockout = form.format !== "round_robin";

  return (
    <Modal title="New tournament" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name">
          <input required maxLength={120} value={form.name} onChange={(e) => set("name", e.target.value)} className={inputClass} placeholder="RSCC Summer Cup" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Season"><input value={form.season} onChange={(e) => set("season", e.target.value)} className={inputClass} placeholder="2026" /></Field>
          <Field label="Format">
            <select value={form.format} onChange={(e) => set("format", e.target.value)} className={inputClass}>
              {Object.entries(FORMAT_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <Field label="Overs per innings"><input type="number" min="1" max="50" value={form.overs} onChange={(e) => set("overs", e.target.value)} className={inputClass} /></Field>
          <Field label="Venue"><input value={form.venue} onChange={(e) => set("venue", e.target.value)} className={inputClass} /></Field>
          <Field label="Start date"><input type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} className={inputClass} /></Field>
          <Field label="End date"><input type="date" min={form.startDate} value={form.endDate} onChange={(e) => set("endDate", e.target.value)} className={inputClass} /></Field>
          {hasLeague && (
            <>
              <Field label="League legs">
                <select value={form.legs} onChange={(e) => set("legs", e.target.value)} className={inputClass}>
                  <option value={1}>Single round robin</option>
                  <option value={2}>Home and away</option>
                </select>
              </Field>
              <Field label="Days between rounds" hint="Used to date generated fixtures.">
                <input type="number" min="0" max="60" value={form.roundIntervalDays} onChange={(e) => set("roundIntervalDays", e.target.value)} className={inputClass} />
              </Field>
            </>
          )}
          {form.format === "league_knockout" && (
            <Field label="Teams qualifying">
              <select value={form.qualifiers} onChange={(e) => set("qualifiers", e.target.value)} className={inputClass}>
                <option value={2}>Top 2 (final)</option>
                <option value={4}>Top 4 (semi-finals)</option>
                <option value={8}>Top 8 (quarter-finals)</option>
              </select>
            </Field>
          )}
        </div>

        <fieldset>
          <legend className="text-sm font-bold text-slate-700">
            Teams <span className="font-normal text-slate-400">({form.teams.length} selected{form.format === "knockout" ? "; knockout needs 2, 4 or 8" : ""})</span>
          </legend>
          {teams.length === 0 ? (
            <Notice>No teams exist yet. Create teams first from the Teams page.</Notice>
          ) : (
            <div className="mt-2 grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2">
              {teams.map((team) => (
                <label key={team._id} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${form.teams.includes(team._id) ? "border-rscc-blue bg-blue-50" : "border-slate-200"}`}>
                  <input type="checkbox" checked={form.teams.includes(team._id)} onChange={() => toggleTeam(team._id)} />
                  <span className="font-semibold">{team.name}</span>
                  <span className="ml-auto text-xs text-slate-400">{team.category}</span>
                </label>
              ))}
            </div>
          )}
        </fieldset>

        {hasKnockout && form.format === "league_knockout" && form.teams.length > 0 && form.teams.length < Number(form.qualifiers) && (
          <Notice tone="red">Select at least {form.qualifiers} teams for a top-{form.qualifiers} knockout.</Notice>
        )}
        {error && <Notice tone="red">{error}</Notice>}

        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={onClose} className={secondaryButton}>Cancel</button>
          <button disabled={saving || form.teams.length < 2} className={primaryButton}>{saving ? "Creating…" : "Create tournament"}</button>
        </div>
      </form>
    </Modal>
  );
}
