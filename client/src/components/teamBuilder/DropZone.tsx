import type { ReactNode } from 'react';
import type { Side } from './shared';
import type { Board } from './useDragAssign';

export function DropZone({
    board,
    side,
    className,
    children,
}: {
    board: Board;
    side: Side;
    className: string;
    children: ReactNode;
}) {
    const canDrop = board.drag?.over === side || board.held !== null;
    return (
        //biome-ignore lint/a11y/noStaticElementInteractions: the move buttons on each row do the same by keyboard
        //biome-ignore lint/a11y/useKeyWithClickEvents: the move buttons on each row do the same by keyboard
        <div
            ref={board.zones[side]}
            onClick={() => board.placeHeld(side)}
            //iOS Safari only sends clicks to elements with cursor-pointer
            className={`cursor-pointer rounded-xl border transition sm:cursor-auto ${className} ${
                canDrop ? 'ring-2 ring-indigo-400/70 bg-indigo-500/10' : ''
            }`}
        >
            {children}
        </div>
    );
}
