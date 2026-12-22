import type { Player } from '../../api/types';
import { Bench, TeamPanel } from './TeamPanels';
import { totalOf } from './shared';
import type { useDragAssign } from './useDragAssign';

type DragAssign = ReturnType<typeof useDragAssign>;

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
    board: DragAssign;
    byId: Map<string, Player>;
    totalValid: number;
    rollsShown: number;
}) {
    const { assign, bench, drag, held } = board;
    //The server divides both totals by the larger team too
    const divisor = Math.max(assign.a.length, assign.b.length, 1);
    const avgA = Math.round(totalOf(assign.a, byId) / divisor);
    const avgB = Math.round(totalOf(assign.b, byId) / divisor);
    const shared = {
        byId,
        dragId: drag?.id ?? null,
        heldId: held,
        onGrab: board.onGrab,
        onMove: board.moveTo,
        onZoneTap: board.placeHeld,
        onRowTap: board.onRowTap,
    };
    const dropActive = (side: 'a' | 'b' | 'bench') => drag?.over === side || held !== null;

    return (
        <>
            <Fairness gap={Math.abs(avgA - avgB)} totalValid={totalValid} rollsShown={rollsShown} />
            <div className="flex flex-col gap-3 sm:flex-row">
                <TeamPanel {...shared} label="Team A" side="a" ids={assign.a} avg={avgA} highlight="border-sky-700/40" dropActive={dropActive('a')} zoneRef={board.zoneA} />
                <TeamPanel {...shared} label="Team B" side="b" ids={assign.b} avg={avgB} highlight="border-rose-700/40" dropActive={dropActive('b')} zoneRef={board.zoneB} />
            </div>
            <div className="mt-3">
                <Bench {...shared} ids={bench} dropActive={dropActive('bench')} zoneRef={board.zoneBench} />
            </div>
        </>
    );
}

export function DragGhost({ drag, byId }: { drag: DragAssign['drag']; byId: Map<string, Player> }) {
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
