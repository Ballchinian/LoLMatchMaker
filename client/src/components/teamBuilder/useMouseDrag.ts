import { useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { DragState, Side } from './shared';

export type Zones = Record<Side, RefObject<HTMLDivElement | null>>;

const SIDES: Side[] = ['a', 'b', 'bench'];
const DRAG_THRESHOLD_PX = 6;

function zoneAt(zones: Zones, { clientX: x, clientY: y }: PointerEvent): Side | null {
    const isInside = (side: Side) => {
        const r = zones[side].current?.getBoundingClientRect();
        return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };
    return SIDES.find(isInside) ?? null;
}

export function useMouseDrag(
    zones: Zones,
    onDrop: (id: string, target: Side) => void,
    onClick: (id: string, from: Side) => void,
) {
    const [drag, setDrag] = useState<DragState | null>(null);

    const startDrag = (e: ReactPointerEvent, id: string, from: Side) => {
        const { clientX: startX, clientY: startY } = e;
        const listeners = new AbortController();
        let dragging = false;

        const move = (ev: PointerEvent) => {
            dragging ||= Math.hypot(ev.clientX - startX, ev.clientY - startY) > DRAG_THRESHOLD_PX;
            if (dragging) setDrag({ id, x: ev.clientX, y: ev.clientY, over: zoneAt(zones, ev) });
        };
        const stop = () => {
            listeners.abort();
            setDrag(null);
        };
        const release = (ev: PointerEvent) => {
            stop();
            if (!dragging) return onClick(id, from);
            const target = zoneAt(zones, ev);
            if (target) onDrop(id, target);
        };

        window.addEventListener('pointermove', move, listeners);
        window.addEventListener('pointerup', release, listeners);
        window.addEventListener('pointercancel', stop, listeners);
    };

    return { drag, startDrag };
}
