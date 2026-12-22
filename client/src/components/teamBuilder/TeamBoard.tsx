import type { Player } from '../../api/types';
import { Bench } from './Bench';
import { TeamPanel } from './TeamPanel';
import { totalOf } from './shared';
import type { Board } from './useDragAssign';

function Fairness({ gap, totalValid, rollsShown }: { gap: number; totalValid: number; rollsShown: number }) {
    return (
        <div className="mb-4 flex items-center justify-between">
            <div>
                <p className="text-xs uppercase tracking-wide text-slate-400">Fairness</p>
                <p className="text-2xl font-black text-white">
                    {gap.toFixed(0)}
                    <span className="ml-1 text-sm font-medium text-slate-400">avg MMR gap</span>
                </p>
            </div>
            <div className="text-right text-xs text-slate-400">
                {totalValid > 0 && <p>{totalValid} valid splits</p>}
                <p>{rollsShown} auto-rolls shown</p>
            </div>
        </div>
    );
}

export function TeamBoard({
    board,
    byId,
    totalValid,
    rollsShown,
}: {
    board: Board;
    byId: Map<string, Player>;
    totalValid: number;
    rollsShown: number;
}) {
    const { assign } = board;
    //The server divides both totals by the larger team too
    const divisor = Math.max(assign.a.length, assign.b.length, 1);
    const avgA = Math.round(totalOf(assign.a, byId) / divisor);
    const avgB = Math.round(totalOf(assign.b, byId) / divisor);

    return (
        <>
            <Fairness gap={Math.abs(avgA - avgB)} totalValid={totalValid} rollsShown={rollsShown} />
            <div className="flex flex-col gap-3 sm:flex-row">
                <TeamPanel board={board} byId={byId} side="a" avg={avgA} />
                <TeamPanel board={board} byId={byId} side="b" avg={avgB} />
            </div>
            <div className="mt-3">
                <Bench board={board} byId={byId} />
            </div>
        </>
    );
}

export function DragGhost({ drag, byId }: { drag: Board['drag']; byId: Map<string, Player> }) {
    const player = drag && byId.get(drag.id);
    if (!player) return null;
    return (
        <div
            className="pointer-events-none fixed z-50 flex items-center gap-2 rounded-full border border-indigo-400 bg-slate-900 px-3 py-1.5 text-sm shadow-lg shadow-indigo-950/50"
            style={{ left: drag.x + 10, top: drag.y + 10 }}
        >
            <span className="font-medium text-white">{player.displayName}</span>
            <span className="text-indigo-300">{player.effectiveMmr}</span>
        </div>
    );
}
