import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { Assignment, Side } from './shared';
import { useMouseDrag } from './useMouseDrag';

export type Board = ReturnType<typeof useDragAssign>;

function useZones() {
    const a = useRef<HTMLDivElement | null>(null);
    const b = useRef<HTMLDivElement | null>(null);
    const bench = useRef<HTMLDivElement | null>(null);
    return { a, b, bench };
}

function useAssignment(selectedIds: string[]) {
    const [assign, setAssign] = useState<Assignment>({ a: [], b: [] });

    useEffect(() => {
        const stillSelected = (id: string) => selectedIds.includes(id);
        setAssign((prev) => ({ a: prev.a.filter(stillSelected), b: prev.b.filter(stillSelected) }));
    }, [selectedIds]);

    const bench = useMemo(
        () => selectedIds.filter((id) => !assign.a.includes(id) && !assign.b.includes(id)),
        [selectedIds, assign],
    );
    const place = (id: string, target: Side) =>
        setAssign((prev) => {
            const without = (ids: string[]) => ids.filter((x) => x !== id);
            const next = { a: without(prev.a), b: without(prev.b) };
            if (target !== 'bench') next[target].push(id);
            return next;
        });
    return { assign, setAssign, bench, place };
}

export function useDragAssign(selectedIds: string[], toggle: (id: string) => void) {
    const { assign, setAssign, bench, place } = useAssignment(selectedIds);
    const [held, setHeld] = useState<string | null>(null);
    //'touch' until a pointer event says otherwise, so taps still work where those events never fire
    const lastPointerType = useRef('touch');
    const zones = useZones();

    useEffect(() => {
        setHeld((prev) => (prev && !selectedIds.includes(prev) ? null : prev));
    }, [selectedIds]);

    const moveTo = (id: string, target: Side) => {
        setHeld(null);
        place(id, target);
    };
    const { drag, startDrag } = useMouseDrag(zones, moveTo, (id, from) =>
        from === 'bench' ? toggle(id) : moveTo(id, 'bench'),
    );

    const placeHeld = (target: Side) => {
        if (held) moveTo(held, target);
    };
    const onRowTap = (id: string, from: Side) => {
        if (lastPointerType.current === 'mouse') return;
        //A finger aiming for a box often lands on a row in it, so that places the held player too
        if (held && held !== id) return moveTo(held, from);
        setHeld(held === id ? null : id);
    };
    const onGrab = (e: PointerEvent, id: string, from: Side) => {
        lastPointerType.current = e.pointerType || 'touch';
        //Dragging by touch would fight page scrolling, so touch and pen use onRowTap
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        e.preventDefault();
        setHeld(null);
        startDrag(e, id, from);
    };

    return { assign, setAssign, bench, moveTo, drag, held, placeHeld, onRowTap, zones, onGrab };
}
