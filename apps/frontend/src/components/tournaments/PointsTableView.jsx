import { EmptyState, Panel, teamName } from "./shared";

const COLUMNS = [
  ["played", "P"], ["won", "W"], ["lost", "L"], ["tied", "T"], ["noResult", "NR"],
];

const formatNrr = (value) => `${value > 0 ? "+" : ""}${value.toFixed(3)}`;

export default function PointsTableView({ rows, qualifiers = 0, showQualification }) {
  if (!rows?.length) {
    return <EmptyState title="No teams yet">Teams will appear here once added to the tournament.</EmptyState>;
  }
  const noneWon = rows.every((row) => row.played === 0);

  return (
    <Panel className="p-0">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <caption className="sr-only">Tournament points table</caption>
          <thead className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="py-3 pl-5 text-left">#</th>
              <th className="text-left">Team</th>
              {COLUMNS.map(([key, label]) => <th key={key} className="px-2 text-center">{label}</th>)}
              <th className="px-2 text-center">NRR</th>
              <th className="pr-5 text-center">Pts</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const qualifies = showQualification && qualifiers && row.position <= qualifiers && !noneWon;
              return (
                <tr key={row.team?._id || row.position} className="border-b border-slate-50 last:border-0">
                  <td className="py-3 pl-5">
                    <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-black ${qualifies ? "bg-emerald-100 text-emerald-700" : "text-slate-500"}`}>
                      {row.position}
                    </span>
                  </td>
                  <td className="font-bold text-slate-900">
                    {row.team?.name || teamName(row.team)}
                  </td>
                  {COLUMNS.map(([key]) => <td key={key} className="px-2 text-center tabular-nums text-slate-600">{row[key]}</td>)}
                  <td className={`px-2 text-center tabular-nums ${row.nrr > 0 ? "text-emerald-600" : row.nrr < 0 ? "text-red-600" : "text-slate-500"}`}>{formatNrr(row.nrr)}</td>
                  <td className="pr-5 text-center text-base font-black tabular-nums">{row.points}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
        Calculated from completed league results only.
        {showQualification && qualifiers > 0 && " Green positions qualify for the knockout."}
      </p>
    </Panel>
  );
}
