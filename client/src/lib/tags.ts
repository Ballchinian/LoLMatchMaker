import type { Player } from '../api/types';

export const UNTAGGED = '__untagged__';

//Ignores case, so "Main" and "main" count as one tag
export function collectTags(players: Player[]): string[] {
    const seen = new Map<string, string>();
    for (const p of players) {
        for (const t of p.tags ?? []) {
        const key = t.toLowerCase();
        if (!seen.has(key)) seen.set(key, t);
        }
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

export function hasUntagged(players: Player[]): boolean {
    return players.some((p) => (p.tags?.length ?? 0) === 0);
}

//Any one of the selected tags is enough
export function matchesTagFilter(player: Player, selectedKeys: Set<string>): boolean {
    if (selectedKeys.size === 0) return true;
    const tags = player.tags ?? [];
    if (tags.length === 0) return selectedKeys.has(UNTAGGED);
    return tags.some((t) => selectedKeys.has(t.toLowerCase()));
}
