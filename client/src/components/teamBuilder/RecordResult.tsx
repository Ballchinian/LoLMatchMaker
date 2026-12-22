import { btnGhost, btnPrimary } from '../ui';
import { SaveError, type SaveMatch } from './useSaveMatch';

export function RecordResult({ save, teamsReady }: { save: SaveMatch; teamsReady: boolean }) {
    const disabled = !teamsReady || save.isPending;
    const record = (winner: 'A' | 'B') => {
        if (window.confirm(`Record Team ${winner} as the winner? MMR is applied immediately (reversible from the Matches tab).`)) {
            save.mutate({ winner });
        }
    };

    return (
        <div className="mt-4 border-t border-slate-800 pt-4">
            <p className="mb-2 text-xs uppercase tracking-wide text-slate-400">Record result</p>
            <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={btnGhost} disabled={disabled} onClick={() => record('A')}>
                    Team A won
                </button>
                <button type="button" className={btnGhost} disabled={disabled} onClick={() => record('B')}>
                    Team B won
                </button>
                <span className="text-slate-400">·</span>
                <button type="button" className={btnPrimary} disabled={disabled} onClick={() => save.mutate({})}>
                    Save as pending
                </button>
                {!teamsReady && <span className="text-xs text-slate-400">Both teams need a player.</span>}
            </div>
            <SaveError save={save} />
            <p className="mt-2 text-xs text-slate-400">
                Confirming applies MMR immediately. "Save as pending" locks the matchup for confirmation later.
            </p>
        </div>
    );
}
