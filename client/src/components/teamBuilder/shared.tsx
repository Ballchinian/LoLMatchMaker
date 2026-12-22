import type { Player } from '../../api/types';

export type Side = 'a' | 'b' | 'bench';

export interface Assignment {
    a: string[];
    b: string[];
}

//Set only once the press has moved past the threshold
export interface DragState {
    id: string;
    x: number;
    y: number;
    over: Side | null;
}

export function Value({ player }: { player: Player }) {
    return <span className="w-12 text-right font-semibold text-indigo-300">{player.effectiveMmr}</span>;
}

export function totalOf(ids: string[], byId: Map<string, Player>): number {
    return ids.reduce((s, id) => s + (byId.get(id)?.effectiveMmr ?? 0), 0);
}
