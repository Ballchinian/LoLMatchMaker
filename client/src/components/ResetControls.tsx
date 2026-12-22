import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiErrorMessage, deletePlayer, resetPlayer } from '../api/client';
import type { Player, ResetView } from '../api/types';

function viewLine(v: ResetView): string {
    return `MMR ${v.mmr} (seed ${v.seedMMR}) · ±${v.rd} · ${v.wins}W ${v.losses}L over ${v.gamesPlayed} games` +
        (v.riotRank ? ` · Riot ${v.riotRank}` : '');
}

export function PlayerReset({ player }: { player: Player }) {
    const qc = useQueryClient();
    const [summary, setSummary] = useState<string | null>(null);

    const reset = useMutation({
        mutationFn: () => resetPlayer(player.id),
        onSuccess: ({ before, after, refreshedFromRiot }) => {
            qc.invalidateQueries({ queryKey: ['players'] });
            setSummary(
                `${refreshedFromRiot ? 'Refetched from Riot. ' : ''}Before: ${viewLine(before)} → After: ${viewLine(after)}`,
            );
        },
    });

    return (
        <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
                type="button"
                className="rounded border border-rose-800/60 px-2 py-0.5 text-rose-300 transition hover:border-rose-600 disabled:opacity-50"
                disabled={reset.isPending}
                onClick={() => {
                    if (
                        window.confirm(
                            `Reset ${player.displayName}?\n\n` +
                            `Current: MMR ${player.mmr} (seed ${player.seedMMR}), ±${player.rd}, ${player.wins}W ${player.losses}L over ${player.gamesPlayed} games.\n\n` +
                            `This refetches their Riot details (rank, name), reseeds MMR/RD from it and zeroes their W/L record. ` +
                            `Their Discord link is kept. This cannot be undone.`,
                        )
                    ) {
                        setSummary(null);
                        reset.mutate();
                    }
                }}
            >
                {reset.isPending ? 'Resetting...' : '♻️ Reset player'}
            </button>
            {summary && <span className="text-emerald-400">{summary}</span>}
            {reset.isError && <span role="alert" className="text-rose-400">{apiErrorMessage(reset.error)}</span>}
        </div>
    );
}

export function DeletePlayer({ player }: { player: Player }) {
    const qc = useQueryClient();

    const del = useMutation({
        mutationFn: () => deletePlayer(player.id),
        onSuccess: () => qc.invalidateQueries({ queryKey: ['players'] }),
    });

    return (
        <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
                type="button"
                className="rounded border border-rose-800/60 px-2 py-0.5 text-rose-300 transition hover:border-rose-600 disabled:opacity-50"
                disabled={del.isPending}
                onClick={() => {
                    if (
                        window.confirm(
                            `Permanently delete ${player.displayName}?\n\n` +
                            `This removes them from the roster entirely (their Discord link too). ` +
                            `Confirmed match history keeps its own name/MMR snapshots and is unaffected. This cannot be undone.`,
                        )
                    ) {
                        del.mutate();
                    }
                }}
            >
                {del.isPending ? 'Deleting...' : '🗑️ Delete player'}
            </button>
            {del.isError && <span role="alert" className="text-rose-400">{apiErrorMessage(del.error)}</span>}
        </div>
    );
}
