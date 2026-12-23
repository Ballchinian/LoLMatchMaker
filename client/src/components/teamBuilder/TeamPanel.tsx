import type { Player } from '../../api/types';
import { RankBadge } from '../RankBadge';
import { DraggablePlayer, MoveButton } from './DraggablePlayer';
import { DropZone } from './DropZone';
import { Value } from './shared';
import type { Board } from './useDragAssign';

type Team = 'a' | 'b';

const TEAM = {
    a: { label: 'Team A', border: 'border-sky-700/40' },
    b: { label: 'Team B', border: 'border-rose-700/40' },
};
const ROW_BUTTON = 'rounded border border-slate-700 px-1.5 text-xs text-slate-400 hover:text-white';

function TeamRow({ board, player, side }: { board: Board; player: Player; side: Team }) {
    const other = side === 'a' ? 'b' : 'a';
    return (
        <DraggablePlayer
            as="li"
            board={board}
            id={player.id}
            side={side}
            title="Drag to a team or the bench · click to send to bench"
            className="flex flex-wrap gap-y-1 rounded-lg bg-slate-900/50 px-2 py-1.5"
        >
            <span className="w-full truncate text-sm text-slate-200">{player.displayName}</span>
            <span className="mr-auto">
                <RankBadge rank={player.rank} size="sm" />
            </span>
            <Value player={player} />
            <MoveButton className={ROW_BUTTON} title={`Move to ${TEAM[other].label}`} onMove={() => board.moveTo(player.id, other)}>
                ⇄
            </MoveButton>
            <MoveButton className={ROW_BUTTON} title="Send to bench" onMove={() => board.moveTo(player.id, 'bench')}>
                ↧
            </MoveButton>
        </DraggablePlayer>
    );
}

export function TeamPanel({
    board,
    byId,
    side,
    avg,
}: {
    board: Board;
    byId: Map<string, Player>;
    side: Team;
    avg: number;
}) {
    const ids = board.assign[side];
    return (
        <DropZone board={board} side={side} className={`min-w-0 flex-1 bg-slate-950/40 p-3 ${TEAM[side].border}`}>
            <div className="mb-3 flex items-center justify-between">
                <h4 className="font-bold text-white">{TEAM[side].label}</h4>
                <span className="text-xs text-slate-400">
                    {ids.length} · avg <span className="font-bold text-indigo-300">{avg}</span>
                </span>
            </div>
            <ul className="space-y-1.5">
                {ids.map((id) => {
                    const player = byId.get(id);
                    return player && <TeamRow key={id} board={board} player={player} side={side} />;
                })}
                {ids.length === 0 && <li className="px-1 py-2 text-xs text-slate-400">empty, drop or tap players here</li>}
            </ul>
        </DropZone>
    );
}
