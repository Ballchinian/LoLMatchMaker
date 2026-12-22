import { useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getMatches } from '../api/client';
import type { MatchRecord, Player } from '../api/types';

interface GameLine {
    id: string;
    name?: string;
    when: string;
    side: 'A' | 'B';
    won: boolean;
    before: number;
    after: number;
    delta: number;
}

function gameLine(match: MatchRecord, playerId: string): GameLine | null {
    const inA = match.teamA.find((e) => e.player === playerId);
    const entry = inA ?? match.teamB.find((e) => e.player === playerId);
    if (!entry || entry.before == null || entry.after == null) return null;
    const side = inA ? 'A' : 'B';
    return {
        id: match._id,
        name: match.name,
        when: match.confirmedAt ?? match.createdAt,
        side,
        won: match.winner === side,
        before: entry.before,
        after: entry.after,
        delta: entry.delta ?? entry.after - entry.before,
    };
}

function confirmedGames(matches: MatchRecord[], playerId: string): GameLine[] {
    return matches
        .filter((m) => m.status === 'confirmed')
        .map((m) => gameLine(m, playerId))
        .filter((line) => line !== null)
        .sort((a, b) => new Date(b.when).getTime() - new Date(a.when).getTime());
}

function MmrChange({ value }: { value: number }) {
    return (
        <span className={`font-semibold ${value >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {value >= 0 ? `+${value}` : value}
        </span>
    );
}

const TITLE_ID = 'match-history-title';

function Header({ player }: { player: Player }) {
    return (
        <div className="mb-4 flex items-start justify-between gap-4">
            <div>
                <h3 id={TITLE_ID} className="text-lg font-bold text-white">
                    {player.displayName}
                </h3>
                <p className="text-xs text-slate-400">
                    MMR <span className="font-semibold text-indigo-300">{player.effectiveMmr}</span> · ±{player.rd} ·{' '}
                    {player.wins}W {player.losses}L over {player.gamesPlayed} games
                </p>
            </div>
            <form method="dialog">
                <button type="submit" className="h-6 w-6 text-slate-400 hover:text-white" aria-label="Close" title="Close">
                    ✕
                </button>
            </form>
        </div>
    );
}

function Summary({ games }: { games: GameLine[] }) {
    const wins = games.filter((g) => g.won).length;
    return (
        <div className="mb-3 flex items-center gap-4 text-xs text-slate-400">
            <span>
                Last {games.length} game{games.length === 1 ? '' : 's'}: {wins}W {games.length - wins}L
            </span>
            <span>
                Net <MmrChange value={games.reduce((sum, g) => sum + g.delta, 0)} /> MMR
            </span>
        </div>
    );
}

function GameRow({ game }: { game: GameLine }) {
    const resultTone = game.won ? 'bg-emerald-900/40 text-emerald-300' : 'bg-rose-900/40 text-rose-300';
    return (
        <li className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/40 px-3 py-2 text-sm">
            <span className="flex items-center gap-2">
                <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${resultTone}`}>
                    {game.won ? 'WIN' : 'LOSS'}
                </span>
                <span className="text-slate-300">{game.name ?? 'Match'}</span>
                <span className="text-xs text-slate-400">Team {game.side}</span>
            </span>
            <span className="flex items-center gap-2">
                <span className="text-slate-400">
                    {game.before}→{game.after}
                </span>
                <MmrChange value={game.delta} />
            </span>
        </li>
    );
}

export function PlayerHistoryModal({ player, onClose }: { player: Player; onClose: () => void }) {
    const { data: matches } = useQuery({ queryKey: ['matches'], queryFn: getMatches });
    const games = useMemo(() => confirmedGames(matches ?? [], player.id), [matches, player.id]);
    const latest = games[0];
    const dialog = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        if (!dialog.current?.open) dialog.current?.showModal();
    }, []);

    return (
        //biome-ignore lint/a11y/useKeyWithClickEvents: the browser already closes a dialog on Escape
        <dialog
            ref={dialog}
            aria-labelledby={TITLE_ID}
            className="fixed inset-0 flex h-full max-h-none w-full max-w-none items-start justify-center overflow-y-auto bg-slate-950/70 p-4 text-inherit sm:p-10"
            onClose={onClose}
            onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        >
            <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
                <Header player={player} />
                {latest ? (
                    <>
                        <Summary games={games} />
                        <ul className="max-h-[50vh] space-y-1.5 overflow-y-auto">
                            {games.map((g) => <GameRow key={g.id} game={g} />)}
                        </ul>
                        <p className="mt-3 text-[11px] text-slate-400">{new Date(latest.when).toLocaleString()} (most recent)</p>
                    </>
                ) : (
                    <p className="text-sm text-slate-400">No confirmed inhouse games yet.</p>
                )}
            </div>
        </dialog>
    );
}
