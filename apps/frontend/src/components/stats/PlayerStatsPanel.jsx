import { Panel, EmptyState, formatDate } from "../tournaments/shared";

const dash = (v) => (v === null || v === undefined ? "—" : v);

export function StatGrid({ items }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map(([label, value]) => (
        <div key={label} className="rounded-xl bg-slate-50 px-3 py-2.5">
          <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{label}</dt>
          <dd className="mt-0.5 text-lg font-black tabular-nums text-slate-900">{dash(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

const batLine = (b) => (b ? `${b.runs}${b.out ? "" : "*"} (${b.balls})` : "DNB");
const bowlLine = (w) => (w && w.legalBalls > 0 ? `${w.wickets}/${w.runs} (${Math.floor(w.legalBalls / 6)}.${w.legalBalls % 6})` : "—");

/** Career figures and match-by-match log for one player. `data` = GET /stats/players/:id. */
export default function PlayerStatsPanel({ data }) {
  const { stats, matches } = data;
  if (!stats.matches) {
    return (
      <EmptyState title="No scored matches yet">
        Statistics appear here once this player has played in a match that was scored ball by ball and completed.
      </EmptyState>
    );
  }
  const { batting, bowling, fielding } = stats;
  return (
    <div className="space-y-5">
      <Panel>
        <h3 className="mb-3 font-black">Batting</h3>
        <StatGrid items={[
          ["Matches", stats.matches], ["Innings", batting.innings], ["Runs", batting.runs], ["Highest", batting.highestText],
          ["Average", batting.average], ["Strike rate", batting.strikeRate], ["50s / 100s", `${batting.fifties} / ${batting.hundreds}`], ["Not outs", batting.notOuts],
          ["Fours", batting.fours], ["Sixes", batting.sixes], ["Ducks", batting.ducks], ["Balls", batting.balls],
        ]} />
      </Panel>
      <Panel>
        <h3 className="mb-3 font-black">Bowling</h3>
        <StatGrid items={[
          ["Innings", bowling.innings], ["Overs", bowling.overs], ["Wickets", bowling.wickets], ["Best", bowling.bestText],
          ["Average", bowling.average], ["Economy", bowling.economy], ["Strike rate", bowling.strikeRate], ["Maidens", bowling.maidens],
          ["4w / 5w", `${bowling.fourWickets} / ${bowling.fiveWickets}`], ["Dots", bowling.dots], ["Wides", bowling.wides], ["No-balls", bowling.noballs],
        ]} />
      </Panel>
      <Panel>
        <h3 className="mb-3 font-black">Fielding</h3>
        <StatGrid items={[["Catches", fielding.catches], ["Stumpings", fielding.stumpings], ["Run-outs", fielding.runOuts], ["Dismissals", fielding.dismissals]]} />
      </Panel>
      <Panel>
        <h3 className="mb-3 font-black">Match log</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="border-y text-xs uppercase text-slate-400">
              <tr><th className="py-2">Date</th><th>Opponent</th><th>Batting</th><th>Bowling</th><th className="text-right">Ct/St/RO</th></tr>
            </thead>
            <tbody>
              {matches.map((m) => (
                <tr key={m.matchId} className="border-b last:border-0">
                  <td className="py-2.5 text-slate-500">{formatDate(m.date)}</td>
                  <td className="font-semibold">{m.opponent || "—"}</td>
                  <td className="tabular-nums">{batLine(m.batting)}</td>
                  <td className="tabular-nums">{bowlLine(m.bowling)}</td>
                  <td className="text-right tabular-nums">{m.fielding.catches}/{m.fielding.stumpings}/{m.fielding.runOuts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-slate-400">* not out · DNB did not bat. Figures cover completed matches scored ball by ball.</p>
      </Panel>
    </div>
  );
}
