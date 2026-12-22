import { Card, btnGhost, btnPrimary } from '../ui';

export function BalanceControls({
    canBalance,
    isBalancing,
    hasTeams,
    notice,
    onGenerate,
    onReroll,
    onClear,
}: {
    canBalance: boolean;
    isBalancing: boolean;
    hasTeams: boolean;
    notice: string | null;
    onGenerate: () => void;
    onReroll: () => void;
    onClear: () => void;
}) {
    return (
        <Card>
            <div className="flex flex-wrap items-center gap-3">
                <button type="button" className={btnPrimary} onClick={onGenerate} disabled={!canBalance || isBalancing}>
                    {isBalancing ? 'Balancing...' : 'Auto-balance'}
                </button>
                <button type="button" className={btnGhost} onClick={onReroll} disabled={!canBalance || isBalancing}>
                    Reroll (no repeat)
                </button>
                {hasTeams && (
                    <button type="button" className={btnGhost} onClick={onClear}>
                        Clear teams
                    </button>
                )}
                {!canBalance && <span className="text-sm text-slate-400">Pick at least 2 players.</span>}
            </div>
            <p className="mt-3 text-xs text-slate-400">
                Auto-balance fills the teams fairly; then drag players between the team boxes and the bench
                (click a team player to bench them, click a bench player to unselect them). The ⇄ / ↧ / →A /
                →B buttons still work too. On a touch screen, tap a player to pick them up, then tap Team A,
                Team B or the bench to place them.
            </p>
            {notice && <p role="status" className="mt-2 text-sm text-amber-300">{notice}</p>}
        </Card>
    );
}
