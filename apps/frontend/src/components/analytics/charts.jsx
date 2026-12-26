/* Small dependency-free SVG charts. Each carries a text alternative. */
const W = 560;
const H = 220;
const PAD = { l: 36, r: 12, t: 12, b: 26 };
const COLORS = ["#1d4ed8", "#dc2626"];

const scale = (min, max, a, b) => (v) => a + ((v - min) / (max - min || 1)) * (b - a);
const niceMax = (v) => Math.max(5, Math.ceil(v / 10) * 10);

function Axes({ xTicks, yTicks, x, y, xLabel }) {
  return (
    <g fontSize="10" fill="#94a3b8">
      {yTicks.map((t) => (
        <g key={t}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="#e2e8f0" />
          <text x={PAD.l - 6} y={y(t) + 3} textAnchor="end">{t}</text>
        </g>
      ))}
      {xTicks.map((t) => <text key={t} x={x(t)} y={H - 8} textAnchor="middle">{t}</text>)}
      {xLabel && <text x={W - PAD.r} y={H - 8} textAnchor="end">{xLabel}</text>}
    </g>
  );
}

/** Cumulative runs by over for one or two innings; wickets marked as dots. */
export function WormChart({ series, totalOvers }) {
  const yMax = niceMax(Math.max(...series.flatMap((s) => s.points.map((p) => p.runs)), 0));
  const x = scale(0, totalOvers, PAD.l, W - PAD.r);
  const y = scale(0, yMax, H - PAD.b, PAD.t);
  const step = totalOvers > 10 ? 5 : 1;
  const xTicks = Array.from({ length: Math.floor(totalOvers / step) + 1 }, (_, i) => i * step);
  const yTicks = [0, 1, 2, 3, 4].map((i) => Math.round((yMax / 4) * i));
  const summary = series.map((s) => `${s.label}: ${s.points.at(-1)?.runs ?? 0} runs`).join("; ");
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Run progression by over. ${summary}`} className="w-full">
        <Axes xTicks={xTicks} yTicks={yTicks} x={x} y={y}/>
        {series.map((s, i) => {
          const pts = [{ over: 0, runs: 0 }, ...s.points].map((p) => `${x(p.over)},${y(p.runs)}`).join(" ");
          return (
            <g key={s.label}>
              <polyline points={pts} fill="none" stroke={COLORS[i % 2]} strokeWidth="2.5" strokeLinejoin="round" />
              {s.points.filter((p) => p.wickets > 0).map((p) => <circle key={p.over} cx={x(p.over)} cy={y(p.runs)} r="4" fill="#fff" stroke={COLORS[i % 2]} strokeWidth="2" />)}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-4 text-xs text-slate-500">
        {series.map((s, i) => <span key={s.label} className="inline-flex items-center gap-1.5"><i className="inline-block h-2 w-4 rounded" style={{ background: COLORS[i % 2] }} />{s.label}</span>)}
        <span>○ wicket(s) in the over</span><span>Horizontal axis: overs</span>
      </figcaption>
    </figure>
  );
}

/** Runs per over as bars; overs with wickets are marked. */
export function OverBars({ overs, totalOvers, color = COLORS[0], label }) {
  const yMax = niceMax(Math.max(...overs.map((o) => o.runs), 0));
  const slot = (W - PAD.l - PAD.r) / totalOvers;
  const y = scale(0, yMax, H - PAD.b, PAD.t);
  const yTicks = [0, 1, 2, 3, 4].map((i) => Math.round((yMax / 4) * i));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: runs per over. ${overs.map((o) => `over ${o.over}: ${o.runs}`).join(", ")}`} className="w-full">
      <Axes xTicks={[]} yTicks={yTicks} x={() => 0} y={y} />
      {overs.map((o) => {
        const bx = PAD.l + (o.over - 1) * slot + slot * 0.15;
        return (
          <g key={o.over}>
            <rect x={bx} y={y(o.runs)} width={slot * 0.7} height={H - PAD.b - y(o.runs)} rx="3" fill={color} opacity="0.85" />
            <text x={bx + slot * 0.35} y={H - 8} textAnchor="middle" fontSize="10" fill="#94a3b8">{totalOvers <= 20 || o.over % 5 === 0 ? o.over : ""}</text>
            {o.wickets > 0 && <text x={bx + slot * 0.35} y={y(o.runs) - 4} textAnchor="middle" fontSize="10" fontWeight="700" fill="#dc2626">{"W".repeat(Math.min(o.wickets, 3))}</text>}
          </g>
        );
      })}
    </svg>
  );
}

/** A 0-100 percentage trend (attendance by month). */
export function TrendLine({ points, label }) {
  if (!points.length) return null;
  const x = scale(0, Math.max(points.length - 1, 1), PAD.l + 8, W - PAD.r - 8);
  const y = scale(0, 100, H - PAD.b, PAD.t);
  const known = points.filter((p) => p.value !== null);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}. ${points.map((p) => `${p.label}: ${p.value ?? "no data"}%`).join(", ")}`} className="w-full">
      <g fontSize="10" fill="#94a3b8">
        {[0, 25, 50, 75, 100].map((t) => <g key={t}><line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="#e2e8f0" /><text x={PAD.l - 6} y={y(t) + 3} textAnchor="end">{t}%</text></g>)}
        {points.map((p, i) => <text key={p.label} x={x(i)} y={H - 8} textAnchor="middle">{p.label}</text>)}
      </g>
      {known.length > 1 && <polyline fill="none" stroke={COLORS[0]} strokeWidth="2.5" points={points.map((p, i) => (p.value === null ? null : `${x(i)},${y(p.value)}`)).filter(Boolean).join(" ")} />}
      {points.map((p, i) => p.value !== null && <circle key={p.label} cx={x(i)} cy={y(p.value)} r="4" fill={COLORS[0]} />)}
    </svg>
  );
}
