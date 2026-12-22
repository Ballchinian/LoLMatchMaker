import { useMemo, useState } from 'react';
import type { Player } from '../api/types';
import { matchesTagFilter } from './tags';

export type PlayerFilter = ReturnType<typeof usePlayerFilter>;

export function usePlayerFilter(players: Player[] | undefined) {
    const [tags, setTags] = useState<Set<string>>(new Set());
    const [search, setSearch] = useState('');

    const toggleTag = (key: string) =>
        setTags((prev) => {
            const next = new Set(prev);
            next.has(key) ? next.delete(key) : next.add(key);
            return next;
        });
    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        return (players ?? []).filter(
            (p) => matchesTagFilter(p, tags) && (!q || p.displayName.toLowerCase().includes(q)),
        );
    }, [players, tags, search]);

    return { tags, toggleTag, clearTags: () => setTags(new Set()), search, setSearch, visible };
}
