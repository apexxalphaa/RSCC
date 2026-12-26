import { useEffect, useRef, useState } from "react";
import { oversString, resultText } from "../../utils/cricketEngine";
import { LiveDot, Panel, Pill } from "../tournaments/shared";
import { batterStrikeRate, bowlerEconomy, bowlerOvers, chipTone, nameOf, sideName, sideNames } from "./format";

const reducedMotion = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Counts up to the new value so a boundary visibly "lands".
export function AnimatedNumber({ value }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (reducedMotion() || from.current === value) { setShown(value); from.current = value; return undefined; }
    const start = performance.now();
    const origin = from.current;
    let frame;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 350);
      setShown(Math.round(origin + (value - origin) * t));
      if (t < 1) frame = requestAnimationFrame(tick);
      else from.current = value;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span className="tabular-nums">{shown}</span>;
}

export function OverStrip({ innings, allOvers }) {
  const overs = allOvers ? innings.overs : innings.overs.slice(-2);
  return (
    <ol className="space-y-2" aria-label="Over by over">
      {overs.map((over) => (
        <li key={over.number} className="flex items-center gap-3">
          <span className="w-14 shrink-0 text-xs font-bold text-slate-400">Over {over.number}</span>
          <span className="flex flex-wrap gap-1.5">
            {over.balls.map((ball, i) => (
              <span key={i} className={`inline-flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-xs font-black ${chipTone(ball)}`}>
                {ball.label}
              </span>
            ))}
            {!over.balls.length && <span className="text-xs text-slate-400">—</span>}
          </span>
          <span className="ml-auto text-xs font-bold tabular-nums text-slate-500">{over.runs} runs</span>
        </li>
      ))}
    </ol>
  );
}

function Row({ children, strong }) {
  return <div className={`flex items-center justify-between gap-3 py-1.5 text-sm ${strong ? "font-black text-slate-900" : "text-slate-600"}`}>{children}</div>;
}

export default function Scoreboard({ view, engine, summary, live }) {
  const { match, players } = view;
  const names = sideNames(match);
  const inn = engine.innings[engine.innings.length - 1];
  const s = summary.innings;

  if (!inn) {
    return (
      <Panel className="bg-gradient-to-br from-slate-900 to-rscc-blue-dark text-white">
        <p className="text-sm text-blue-100">{names.home} vs {names.away}</p>
        <p className="mt-2 text-xl font-black">Waiting for the first innings to start</p>
      </Panel>
    );
  }

  const first = engine.innings[0];
  const result = engine.result ? resultText(engine, names) : "";
  const striker = inn.batters[s.striker];
  const nonStriker = inn.batters[s.nonStriker];
  const bowler = inn.bowlers[s.bowler];

  return (
    <div className="space-y-4">
      <Panel className="bg-gradient-to-br from-slate-900 to-rscc-blue-dark text-white">
        <div className="flex flex-wrap items-center gap-2">
          {match.status === "Live" && live && <LiveDot />}
          <Pill tone="info">Innings {inn.no}</Pill>
          {s.freeHit && <span className="rounded-full bg-amber-400 px-2.5 py-1 text-xs font-black text-slate-900">FREE HIT</span>}
        </div>
        <p className="mt-3 text-sm font-semibold text-blue-100">{sideName(match, inn.battingSide)} batting</p>
        <p className="text-5xl font-black leading-none sm:text-6xl" aria-live="polite">
          <AnimatedNumber value={inn.runs} />/<AnimatedNumber value={inn.wickets} />
          <span className="ml-3 text-xl font-bold text-blue-200">({oversString(inn.legalBalls)}/{view.match.overs})</span>
        </p>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-blue-100">
          <span>CRR <b className="text-white">{s.runRate.toFixed(2)}</b></span>
          {s.target !== null && !inn.completed && (
            <>
              <span>Target <b className="text-white">{s.target}</b></span>
              <span><b className="text-white">{Math.max(0, s.runsNeeded)}</b> needed from <b className="text-white">{s.ballsRemaining}</b> balls</span>
              {s.requiredRate && <span>RRR <b className="text-white">{s.requiredRate.toFixed(2)}</b></span>}
            </>
          )}
          {s.target === null && first && <span>Extras <b className="text-white">{s.extrasTotal}</b></span>}
        </div>
        {inn.no === 2 && first && (
          <p className="mt-2 text-xs text-blue-200">{sideName(match, first.battingSide)}: {first.runs}/{first.wickets} ({oversString(first.legalBalls)})</p>
        )}
        {result && <p className="mt-4 rounded-xl bg-white/15 px-4 py-2.5 text-center text-lg font-black">{result}</p>}
        {!result && engine.status === "innings_break" && (
          <p className="mt-4 rounded-xl bg-white/15 px-4 py-2.5 text-center font-bold">
            Innings break · {sideName(match, inn.bowlingSide)} need {inn.runs + 1} to win
          </p>
        )}
      </Panel>

      {!inn.completed && (
        <Panel>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="mb-1 text-xs font-extrabold uppercase tracking-[.14em] text-slate-400">At the crease</h3>
              {[striker, nonStriker].map((b, i) => (
                <Row key={i} strong={i === 0}>
                  <span>{b ? nameOf(players, b.id) : <em className="text-slate-400">Incoming batter</em>}{b && i === 0 ? " *" : ""}</span>
                  {b && <span className="tabular-nums">{b.runs} <span className="text-xs font-normal text-slate-400">({b.balls}) SR {batterStrikeRate(b)}</span></span>}
                </Row>
              ))}
              {s.partnership && <p className="mt-1 text-xs text-slate-400">Partnership {s.partnership.runs} ({s.partnership.balls} balls)</p>}
            </div>
            <div>
              <h3 className="mb-1 text-xs font-extrabold uppercase tracking-[.14em] text-slate-400">Bowling</h3>
              {bowler ? (
                <Row strong>
                  <span>{nameOf(players, bowler.id)}</span>
                  <span className="tabular-nums">{bowlerOvers(bowler)}-{bowler.maidens}-{bowler.runs}-{bowler.wickets}
                    <span className="ml-1 text-xs font-normal text-slate-400">Econ {bowlerEconomy(bowler)}</span></span>
                </Row>
              ) : <p className="py-1.5 text-sm italic text-slate-400">Next bowler to be selected</p>}
            </div>
          </div>
        </Panel>
      )}

      <Panel>
        <h3 className="mb-3 text-xs font-extrabold uppercase tracking-[.14em] text-slate-400">Recent overs</h3>
        <OverStrip innings={inn} />
      </Panel>
    </div>
  );
}
