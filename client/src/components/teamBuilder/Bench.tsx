import type { Player } from '../../api/types';
import { DraggablePlayer, MoveButton } from './DraggablePlayer';
import { DropZone } from './DropZone';
import type { Board } from './useDragAssign';

function BenchChip({ board, player }: { board: Board; player: Player }) {
    return (
        <DraggablePlayer
            as="span"
            board={board}
            id={player.id}
            side="bench"
            title="Drag to a team · click to unselect"
            className="inline-flex rounded-full border border-slate-700 bg-slate-900/60 px-2.5 py-1 text-xs"
        >
            <span className="text-slate-200">{player.displayName}</span>
            <span className="text-indigo-300">{player.effectiveMmr}</span>
            <MoveButton className="text-sky-400 hover:text-sky-300" title="To Team A" onMove={() => board.moveTo(player.id, 'a')}>
                →A
            </MoveButton>
            <MoveButton className="text-rose-400 hover:text-rose-300" title="To Team B" onMove={() => board.moveTo(player.id, 'b')}>
                →B
            </MoveButton>
        </DraggablePlayer>
    );
}

export function Bench({ board, byId }: { board: Board; byId: Map<string, Player> }) {
    const ids = board.bench;
    return (
        <DropZone board={board} side="bench" className="border-slate-800 bg-slate-950/30 p-3">
            <p className="mb-2 text-xs uppercase tracking-wide text-slate-500">Bench ({ids.length})</p>
            <div className="flex flex-wrap gap-2">
                {ids.map((id) => {
                    const player = byId.get(id);
                    return player && <BenchChip key={id} board={board} player={player} />;
                })}
                {ids.length === 0 && <span className="text-xs text-slate-600">empty, drop or tap players here to bench them</span>}
            </div>
        </DropZone>
    );
}
