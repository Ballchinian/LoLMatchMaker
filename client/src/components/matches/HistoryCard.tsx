import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiErrorMessage, reverseMatch } from '../../api/client';
import type { MatchRecord } from '../../api/types';
import { usePrivileged } from '../../lib/usePrivileged';
import { Card } from '../ui';
import { StatusBadge, askFirst } from './shared';
import { TeamSide } from './TeamSide';

function finishedAt({ status, reversedAt, confirmedAt, createdAt }: MatchRecord): string | undefined {
    const when = status === 'reversed' ? reversedAt : (confirmedAt ?? createdAt);
    return when && new Date(when).toLocaleString();
}

function ReverseResult({ id }: { id: string }) {
    const qc = useQueryClient();
    const reverse = useMutation({
        mutationFn: () => reverseMatch(id),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['matches'] });
            qc.invalidateQueries({ queryKey: ['players'] });
        },
    });
    return (
        <div className="mt-3 flex items-center gap-3">
            <button
                type="button"
                className="rounded-lg border border-rose-800/60 px-3 py-1.5 text-xs font-medium text-rose-300 transition hover:border-rose-600 disabled:opacity-50"
                disabled={reverse.isPending}
                onClick={askFirst(
                    "Reverse this match? Each player's MMR and W/L from this game will be undone. It stays in history as reversed.",
                    reverse.mutate,
                )}
            >
                {reverse.isPending ? 'Reversing...' : 'Reverse result'}
            </button>
            {reverse.isError && <span role="alert" className="text-xs text-rose-400">{apiErrorMessage(reverse.error)}</span>}
        </div>
    );
}

function HistoryTeam({ match, side }: { match: MatchRecord; side: 'A' | 'B' }) {
    const won = match.winner === side;
    return (
        <TeamSide
            team={side === 'A' ? match.teamA : match.teamB}
            label={`Team ${side}${won ? ' (won)' : ''}`}
            highlight={
                won && match.status !== 'reversed'
                    ? 'border-emerald-700/50 bg-emerald-950/20'
                    : 'border-slate-800 bg-slate-950/40'
            }
        />
    );
}

export function HistoryCard({ match }: { match: MatchRecord }) {
    const privileged = usePrivileged();
    const reversed = match.status === 'reversed';
    return (
        <Card className={reversed ? 'opacity-70' : ''}>
            <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-2">
                    {reversed && (
                        <StatusBadge tone="border-rose-700/50 bg-rose-900/30 text-rose-300">Reversed</StatusBadge>
                    )}
                    {match.name && <span className="font-semibold text-slate-200">{match.name}</span>}
                    <span>{finishedAt(match)}</span>
                </span>
                <span>
                    win chance A {Math.round((match.expectedA ?? 0) * 100)}%{match.kFactor != null ? ` · K=${match.kFactor}` : ''}
                </span>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
                <HistoryTeam match={match} side="A" />
                <HistoryTeam match={match} side="B" />
            </div>
            {reversed && (
                <p className="mt-3 text-xs text-rose-300/80">
                    MMR changes undone{match.reversedByActor ? ` by ${match.reversedByActor}` : ''}, kept for the record.
                </p>
            )}
            {!reversed && privileged && <ReverseResult id={match._id} />}
        </Card>
    );
}
