import { useState } from 'react';
import type { MatchRecord } from '../../api/types';
import { ACTION_LABEL, type BotAction } from './actionLabels';

const btn =
    'rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed';
const btnIndigo = `${btn} border-indigo-700/60 bg-indigo-900/30 text-indigo-200 hover:border-indigo-500`;
const btnSlate = `${btn} border-slate-700 text-slate-200 hover:border-slate-500`;
const btnAmber = `${btn} border-amber-800/60 bg-amber-950/30 text-amber-300 hover:border-amber-600`;
const btnRose = `${btn} border-rose-800/60 bg-rose-950/30 text-rose-300 hover:border-rose-600`;
const btnEmerald = `${btn} border-emerald-800/60 bg-emerald-950/30 text-emerald-300 hover:border-emerald-600`;

interface RemoteProps {
    busy: boolean;
    onAction: (action: BotAction, winner?: 'A' | 'B') => void;
}

function GameButtons({ busy, onAction }: RemoteProps) {
    return (
        <>
            <button type="button" className={btnSlate} disabled={busy} onClick={() => onAction('join')}>
                🎙 {ACTION_LABEL.join}
            </button>
            <button type="button" className={btnSlate} disabled={busy} onClick={() => onAction('split')}>
                ⚔ {ACTION_LABEL.split}
            </button>
            <button type="button" className={btnAmber} disabled={busy} onClick={() => onAction('cancel')}>
                ↩ {ACTION_LABEL.cancel}
            </button>
        </>
    );
}

function ConfirmWinner({ busy, onAction }: RemoteProps) {
    const [open, setOpen] = useState(false);
    if (!open) {
        return (
            <button type="button" className={btnEmerald} disabled={busy} onClick={() => setOpen(true)}>
                ✔️ {ACTION_LABEL.confirm}...
            </button>
        );
    }
    const choose = (winner?: 'A' | 'B') => {
        onAction('confirm', winner);
        setOpen(false);
    };
    return (
        <span className="inline-flex items-center gap-2">
            <button type="button" className={btnEmerald} disabled={busy} onClick={() => choose('A')}>
                🏆 Team A won
            </button>
            <button type="button" className={btnEmerald} disabled={busy} onClick={() => choose('B')}>
                🏆 Team B won
            </button>
            <button type="button" className={btnSlate} disabled={busy} onClick={() => choose()}>
                🔎 Auto-detect
            </button>
            <button type="button" className="text-xs text-slate-400 hover:text-white" aria-label="Cancel" title="Cancel" onClick={() => setOpen(false)}>
                ✕
            </button>
        </span>
    );
}

function MatchHeading({ match, label, playing }: { match: MatchRecord; label: string; playing: boolean }) {
    const tone = playing
        ? 'border-sky-700/50 bg-sky-900/30 text-sky-300'
        : 'border-amber-700/50 bg-amber-900/30 text-amber-300';
    return (
        <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${tone}`}>
                {playing ? 'In game' : 'Proposed'}
            </span>
            <span className="font-semibold text-white">{label}</span>
            <span className="text-xs text-slate-400">
                {match.teamA.length}v{match.teamB.length}
                {match.reportedBy ? ` · proposed by ${match.reportedBy}` : ''}
            </span>
        </div>
    );
}

export function MatchRemote({ match, busy, onAction }: RemoteProps & { match: MatchRecord }) {
    const playing = match.status === 'inProgress';
    const label = match.name ?? `#${match._id.slice(-4)}`;
    const askToDelete = () => {
        const warning = playing
            ? `Delete the IN-PROGRESS match "${label}"? This voids the game entirely.`
            : `Delete the proposal "${label}"?`;
        if (window.confirm(warning)) onAction('delete');
    };

    return (
        <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4">
            <MatchHeading match={match} label={label} playing={playing} />
            <div className="flex flex-wrap items-center gap-2">
                {playing ? (
                    <GameButtons busy={busy} onAction={onAction} />
                ) : (
                    <button type="button" className={btnIndigo} disabled={busy} onClick={() => onAction('setup')}>
                        ▶ {ACTION_LABEL.setup}
                    </button>
                )}
                <ConfirmWinner busy={busy} onAction={onAction} />
                <button type="button" className={`${btnRose} ml-auto`} disabled={busy} onClick={askToDelete}>
                    🗑 {ACTION_LABEL.delete}
                </button>
            </div>
        </div>
    );
}
