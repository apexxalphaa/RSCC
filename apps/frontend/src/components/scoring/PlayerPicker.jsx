import { Modal } from "../tournaments/shared";
import { nameOf } from "./format";

// Single-choice list used for the incoming batter and the next bowler.
export default function PlayerPicker({ title, hint, options, players, onPick, onClose, disabledNote = {} }) {
  return (
    <Modal title={title} onClose={onClose || (() => {})} dismissible={Boolean(onClose)}>
      {hint && <p className="mb-3 text-sm text-slate-500">{hint}</p>}
      <ul className="grid gap-2">
        {options.map((id) => {
          const note = disabledNote[id];
          return (
            <li key={id}>
              <button
                disabled={Boolean(note)}
                onClick={() => onPick(id)}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-left text-sm font-bold hover:border-rscc-blue hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span>{nameOf(players, id)}</span>
                {note && <span className="text-xs font-normal text-slate-400">{note}</span>}
              </button>
            </li>
          );
        })}
        {!options.length && <li className="text-sm text-slate-500">No players available.</li>}
      </ul>
    </Modal>
  );
}
