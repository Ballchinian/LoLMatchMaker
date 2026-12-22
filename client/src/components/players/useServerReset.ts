import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiErrorMessage, resetPlayer } from '../../api/client';
import type { Player } from '../../api/types';

//Riot's development key allows 100 calls every 2 minutes
const RIOT_PACE_MS = 1500;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Progress {
    done: number;
    total: number;
    current: string;
}

function resetLine({ before, after }: Awaited<ReturnType<typeof resetPlayer>>): string {
    const rankChange =
        before.riotRank === after.riotRank
            ? ''
            : ` (Riot ${before.riotRank ?? 'none'} → ${after.riotRank ?? 'none'})`;
    return `✔ ${after.displayName}: ${before.mmr} → ${after.mmr} MMR, record zeroed${rankChange}`;
}

async function resetEach(players: Player[], onProgress: (progress: Progress) => void, isCancelled: () => boolean) {
    const lines: string[] = [];
    let failed = 0;
    for (const [i, player] of players.entries()) {
        if (isCancelled()) break;
        onProgress({ done: i + 1, total: players.length, current: player.displayName });
        let calledRiot = true;
        try {
            const result = await resetPlayer(player.id);
            lines.push(resetLine(result));
            calledRiot = result.refreshedFromRiot;
        } catch (err) {
            failed += 1;
            lines.push(`❌ ${player.displayName}: ${apiErrorMessage(err)}`);
        }
        if (calledRiot && i + 1 < players.length && !isCancelled()) await sleep(RIOT_PACE_MS);
    }
    return { lines, failed };
}

function confirmTwice(count: number): boolean {
    return (
        window.confirm(`Reset ALL ${count} players on this server? Each one's MMR/RD is reseeded and W/L zeroed (Discord links and match history are kept). This cannot be undone.`) &&
        window.confirm('Are you really sure? This refetches every Riot player one by one and can take a while.')
    );
}

export function useServerReset(players: Player[]) {
    const qc = useQueryClient();
    const [progress, setProgress] = useState<Progress | null>(null);
    const [report, setReport] = useState<string[] | null>(null);
    const cancelled = useRef(false);

    const run = async () => {
        if (players.length === 0 || !confirmTwice(players.length)) return;
        cancelled.current = false;
        setReport(null);
        const { lines, failed } = await resetEach(players, setProgress, () => cancelled.current);
        setProgress(null);
        qc.invalidateQueries({ queryKey: ['players'] });
        const summary =
            `Server reset ${cancelled.current ? 'cancelled' : 'done'}: ${lines.length - failed} reset` +
            (failed ? `, ${failed} failed` : '') +
            ` (of ${players.length}).` +
            (cancelled.current ? ' Remaining players were left unchanged.' : '');
        setReport([summary, ...lines]);
    };
    const cancel = () => {
        cancelled.current = true;
    };

    return { progress, report, run, cancel };
}
