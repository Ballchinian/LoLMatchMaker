import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiErrorMessage, createMatch } from '../../api/client';
import { usePrivileged } from '../../lib/usePrivileged';
import type { Assignment } from './shared';

interface SaveOptions {
    winner?: 'A' | 'B';
    proposedWinner?: 'A' | 'B';
    reportedBy?: string;
    proposedByPlayerId?: string;
}

export type SaveMatch = ReturnType<typeof useSaveMatch>;

function savedNotice(lobbyName: string | undefined, winner: 'A' | 'B' | undefined, privileged: boolean): string {
    if (winner) return `Confirmed. Team ${winner} won. MMR updated.`;
    const lobby = lobbyName ? ` "${lobbyName}"` : '';
    return privileged
        ? `Saved as proposed lobby${lobby}. Confirm the winner from the Matches tab.`
        : `Match proposed${lobby}. Start it from Discord with /match setup, or wait for an admin. You can delete your own proposal from the Matches tab.`;
}

export function useSaveMatch(assign: Assignment, setNotice: (notice: string) => void, onSaved: () => void) {
    const qc = useQueryClient();
    const privileged = usePrivileged();
    return useMutation({
        mutationFn: (opts: SaveOptions) => createMatch({ teamA: assign.a, teamB: assign.b, ...opts }),
        onSuccess: (data, { winner }) => {
            qc.invalidateQueries({ queryKey: ['matches'] });
            if (winner) qc.invalidateQueries({ queryKey: ['players'] });
            setNotice(savedNotice(data.match.name, winner, privileged));
            onSaved();
        },
        onError: (err) => setNotice(apiErrorMessage(err)),
    });
}

export function SaveError({ save }: { save: SaveMatch }) {
    if (!save.isError) return null;
    return <p role="alert" className="mt-2 text-sm text-rose-400">{apiErrorMessage(save.error)}</p>;
}
