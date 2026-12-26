import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { oversString } from "../../utils/cricketEngine";
import { EmptyState, Panel } from "../tournaments/shared";
import { OverStrip } from "./Scoreboard";
import { batterStrikeRate, bowlerEconomy, bowlerOvers, dismissalText, nameOf, sideName } from "./format";

const th = "px-2 py-2 text-right font-bold";

function InningsCard({ innings, view, defaultOpen }) {
  const { match, players, config } = view;
  const [open, setOpen] = useState(defaultOpen);
  const [showOvers, setShowOvers] = useState(false);
  const xi = config.teams[innings.battingSide].players;
  const dnb = xi.filter((id) => !innings.batters[id]);
  const extras = innings.extras;
  const extrasTotal = extras.wide + extras.noball + extras.bye + extras.legbye;

  return (
    <Panel className="p-0">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
      >
        <span>
          <span className="block font-black text-slate-900">{sideName(match, innings.battingSide)}</span>
          <span className="text-xs text-slate-400">Innings {innings.no}{innings.completed ? "" : " · in progress"}</span>
        </span>
        <span className="flex items-center gap-3">
          <span className="text-xl font-black tabular-nums">{innings.runs}/{innings.wickets}
            <span className="ml-1.5 text-sm font-bold text-slate-400">({oversString(innings.legalBalls)})</span></span>
          <ChevronDown size={18} className={`text-slate-400 transition ${open ? "rotate-180" : ""}`} />
        </span>
      </button>

      {open && (
        <div className="space-y-5 border-t border-slate-100 px-5 py-4">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <caption className="sr-only">Batting scorecard</caption>
              <thead className="text-xs uppercase tracking-wide text-slate-400">
                <tr><th className="px-2 py-2 text-left font-bold">Batter</th><th className={th}>R</th><th className={th}>B</th><th className={th}>4s</th><th className={th}>6s</th><th className={th}>SR</th></tr>
              </thead>
              <tbody>
                {innings.battingOrder.map((id) => {
                  const b = innings.batters[id];
                  return (
                    <tr key={id} className="border-t border-slate-50">
                      <td className="px-2 py-2">
                        <span className="font-bold text-slate-900">{nameOf(players, id)}</span>
                        <span className="block text-xs text-slate-400">{dismissalText(players, b)}</span>
                      </td>
                      <td className="px-2 text-right font-black tabular-nums">{b.runs}</td>
                      <td className="px-2 text-right tabular-nums text-slate-500">{b.balls}</td>
                      <td className="px-2 text-right tabular-nums text-slate-500">{b.fours}</td>
                      <td className="px-2 text-right tabular-nums text-slate-500">{b.sixes}</td>
                      <td className="px-2 text-right tabular-nums text-slate-500">{batterStrikeRate(b)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-2 px-2 text-sm text-slate-600">
              <b>Extras</b> {extrasTotal} <span className="text-slate-400">(wd {extras.wide}, nb {extras.noball}, b {extras.bye}, lb {extras.legbye})</span>
            </p>
            <p className="px-2 text-sm font-black">Total {innings.runs}/{innings.wickets} <span className="font-normal text-slate-400">({oversString(innings.legalBalls)} overs)</span></p>
            {dnb.length > 0 && <p className="mt-2 px-2 text-xs text-slate-400">Did not bat: {dnb.map((id) => nameOf(players, id)).join(", ")}</p>}
          </div>

          {innings.fow.length > 0 && (
            <div>
              <h4 className="mb-1 px-2 text-xs font-extrabold uppercase tracking-[.14em] text-slate-400">Fall of wickets</h4>
              <p className="px-2 text-sm text-slate-600">
                {innings.fow.map((f) => `${f.runs}-${f.wicket} (${nameOf(players, f.batter)}, ${f.over} ov)`).join(", ")}
              </p>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <caption className="sr-only">Bowling scorecard</caption>
              <thead className="text-xs uppercase tracking-wide text-slate-400">
                <tr><th className="px-2 py-2 text-left font-bold">Bowler</th><th className={th}>O</th><th className={th}>M</th><th className={th}>R</th><th className={th}>W</th><th className={th}>Econ</th><th className={th}>Wd</th><th className={th}>Nb</th></tr>
              </thead>
              <tbody>
                {innings.bowlingOrder.map((id) => {
                  const b = innings.bowlers[id];
                  return (
                    <tr key={id} className="border-t border-slate-50">
                      <td className="px-2 py-2 font-bold text-slate-900">{nameOf(players, id)}</td>
                      <td className="px-2 text-right tabular-nums">{bowlerOvers(b)}</td>
                      <td className="px-2 text-right tabular-nums text-slate-500">{b.maidens}</td>
                      <td className="px-2 text-right tabular-nums text-slate-500">{b.runs}</td>
                      <td className="px-2 text-right font-black tabular-nums">{b.wickets}</td>
                      <td className="px-2 text-right tabular-nums text-slate-500">{bowlerEconomy(b)}</td>
                      <td className="px-2 text-right tabular-nums text-slate-500">{b.wides}</td>
                      <td className="px-2 text-right tabular-nums text-slate-500">{b.noballs}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div>
            <button onClick={() => setShowOvers(!showOvers)} className="text-sm font-bold text-rscc-blue hover:underline">
              {showOvers ? "Hide over by over" : "Show over by over"}
            </button>
            {showOvers && <div className="mt-3"><OverStrip innings={innings} allOvers /></div>}
          </div>
        </div>
      )}
    </Panel>
  );
}

export default function Scorecard({ view, engine }) {
  if (!engine?.innings.length) {
    return <EmptyState title="No scorecard yet">The scorecard appears once the first innings starts.</EmptyState>;
  }
  return (
    <div className="space-y-3">
      {engine.innings.map((innings, index) => (
        <InningsCard key={innings.no} innings={innings} view={view} defaultOpen={index === engine.innings.length - 1} />
      ))}
    </div>
  );
}
