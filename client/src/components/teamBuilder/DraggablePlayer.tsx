import type { ReactNode } from 'react';
import type { Side } from './shared';
import type { Board } from './useDragAssign';

export function DraggablePlayer({
    as: Tag,
    board,
    id,
    side,
    title,
    className,
    children,
}: {
    as: 'li' | 'span';
    board: Board;
    id: string;
    side: Side;
    title: string;
    className: string;
    children: ReactNode;
}) {
    const dragged = board.drag?.id === id ? 'opacity-30' : '';
    const held = board.held === id ? 'ring-2 ring-indigo-400/80' : '';
    return (
        <Tag
            onPointerDown={(e) => board.onGrab(e, id, side)}
            onClick={(e) => {
                //The zone behind would take the same tap, and putting a held player down would move them to the end of their team
                e.stopPropagation();
                board.onRowTap(id, side);
            }}
            title={title}
            className={`cursor-pointer select-none items-center gap-2 sm:cursor-grab ${className} ${dragged} ${held}`}
        >
            {children}
        </Tag>
    );
}

export function MoveButton({
    title,
    className,
    onMove,
    children,
}: {
    title: string;
    className: string;
    onMove: () => void;
    children: string;
}) {
    return (
        <button
            type="button"
            className={`max-sm:not-focus:sr-only ${className}`}
            aria-label={title}
            title={title}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
                //The row behind the button would take the click as a tap and pick the player up
                e.stopPropagation();
                onMove();
            }}
        >
            {children}
        </button>
    );
}
