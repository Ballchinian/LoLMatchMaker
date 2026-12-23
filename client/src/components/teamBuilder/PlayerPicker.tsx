import type { Player } from '../../api/types';
import { usePlayerFilter, type PlayerFilter } from '../../lib/usePlayerFilter';
import { useSelection } from '../../store/useSelection';
import { RankBadge } from '../RankBadge';
import { TagFilterBar } from '../TagFilterBar';
import { Card } from '../ui';
import { Value } from './shared';

function PickerHeader({ players, filter }: { players: Player[]; filter: PlayerFilter }) {
    const { selectedIds, selectMany, clear } = useSelection();
    const { tags, toggleTag, clearTags, search, setSearch, visible } = filter;
    return (
        <div className="space-y-2 border-b border-slate-800 px-5 py-3">
            <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
                    Pick players ({selectedIds.length} selected)
                </h3>
                <div className="flex items-center gap-2 text-xs">
                    <button
                        type="button"
                        className="text-indigo-300 hover:text-indigo-200"
                        onClick={() => selectMany(visible.map((p) => p.id))}
                    >
                        Select shown ({visible.length})
                    </button>
                    {selectedIds.length > 0 && (
                        <button type="button" className="text-slate-400 hover:text-white" onClick={clear}>
                            Clear
                        </button>
                    )}
                </div>
            </div>
            <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search name"
                placeholder="Search name..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-base text-slate-100 sm:text-sm"
            />
            <TagFilterBar players={players} selected={tags} onToggle={toggleTag} onClear={clearTags} />
        </div>
    );
}

function PickerRow({ player, selected, onToggle }: { player: Player; selected: boolean; onToggle: () => void }) {
    const boxTone = selected ? 'border-indigo-400 bg-indigo-600 text-white' : 'border-slate-600';
    return (
        <button
            type="button"
            onClick={onToggle}
            aria-pressed={selected}
            className={`flex w-full items-center gap-3 px-5 py-2.5 text-left -outline-offset-2 transition ${
                selected ? 'bg-indigo-500/10' : 'hover:bg-slate-800/40'
            }`}
        >
            <span className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${boxTone}`}>{selected && '✓'}</span>
            <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                <span className="max-w-full grow">
                    <span className="block truncate font-medium text-white">{player.displayName}</span>
                    {player.tags.length > 0 && (
                        <span className="block truncate text-xs text-slate-400">{player.tags.join(' · ')}</span>
                    )}
                </span>
                <RankBadge rank={player.rank} size="sm" />
            </span>
            <Value player={player} />
        </button>
    );
}

export function PlayerPicker({ players }: { players: Player[] }) {
    const { selectedIds, toggle } = useSelection();
    const filter = usePlayerFilter(players);

    return (
        <Card className="p-0">
            <PickerHeader players={players} filter={filter} />
            <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-800">
                {filter.visible.map((p) => (
                    <PickerRow key={p.id} player={p} selected={selectedIds.includes(p.id)} onToggle={() => toggle(p.id)} />
                ))}
                {filter.visible.length === 0 && (
                    <p className="px-5 py-6 text-sm text-slate-400">No players match the selected tags.</p>
                )}
            </div>
        </Card>
    );
}
