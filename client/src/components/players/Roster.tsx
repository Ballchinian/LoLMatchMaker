import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiErrorMessage, getPlayers } from '../../api/client';
import type { Player } from '../../api/types';
import { collectTags, matchesTagFilter } from '../../lib/tags';
import { PlayerHistoryModal } from '../PlayerHistoryModal';
import { TagFilterBar } from '../TagFilterBar';
import { Card } from '../ui';
import { RosterRow } from './RosterRow';

type RosterFilter = ReturnType<typeof useRosterFilter>;

function useRosterFilter(players: Player[] | undefined) {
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

function RosterHeader({ players, filter }: { players: Player[]; filter: RosterFilter }) {
    const { tags, toggleTag, clearTags, search, setSearch, visible } = filter;
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
                Roster ({visible.length}
                {visible.length !== players.length ? ` / ${players.length}` : ''})
            </h3>
            <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name..."
                className="w-40 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-100 outline-none focus:border-indigo-500"
            />
            <TagFilterBar players={players} selected={tags} onToggle={toggleTag} onClear={clearTags} />
        </div>
    );
}

export function Roster() {
    const { data: players, isLoading, isError, error } = useQuery({ queryKey: ['players'], queryFn: getPlayers });
    const filter = useRosterFilter(players);
    const [historyOf, setHistoryOf] = useState<Player | null>(null);

    if (isLoading) return <Card>Loading roster...</Card>;
    if (isError) return <Card><span className="text-rose-400">{apiErrorMessage(error)}</span></Card>;
    if (!players || players.length === 0)
        return <Card><span className="text-slate-400">No players yet. Search Riot or add one manually.</span></Card>;

    const allTags = collectTags(players);
    return (
        <>
            {historyOf && <PlayerHistoryModal player={historyOf} onClose={() => setHistoryOf(null)} />}
            <Card className="overflow-hidden p-0">
                <RosterHeader players={players} filter={filter} />
                <div className="divide-y divide-slate-800">
                    {filter.visible.map((p, i) => (
                        <RosterRow key={p.id} player={p} position={i + 1} allTags={allTags} onOpenHistory={() => setHistoryOf(p)} />
                    ))}
                    {filter.visible.length === 0 && (
                        <p className="px-5 py-6 text-sm text-slate-500">No players match the selected tags.</p>
                    )}
                </div>
            </Card>
        </>
    );
}
