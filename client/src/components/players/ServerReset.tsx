import { useQuery } from '@tanstack/react-query';
import { getPlayers } from '../../api/client';
import { useServerReset } from './useServerReset';

function lineTone(line: string, isSummary: boolean): string {
    if (isSummary) return 'mb-2 font-semibold text-emerald-300';
    return line.startsWith('❌') ? 'text-rose-300' : 'text-slate-300';
}

function ResetReport({ lines }: { lines: string[] }) {
    return (
        <div className="mt-3 max-h-64 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/60 p-3">
            {lines.map((line, i) => (
                //biome-ignore lint/suspicious/noArrayIndexKey: lines can repeat and are never reordered
                <p key={i} className={`text-xs ${lineTone(line, i === 0)}`}>
                    {line}
                </p>
            ))}
        </div>
    );
}

export function ServerReset() {
    const { data: players = [] } = useQuery({ queryKey: ['players'], queryFn: getPlayers });
    const { progress, report, run, cancel } = useServerReset(players);

    return (
        <div className="rounded-2xl border border-rose-900/40 bg-rose-950/10 p-5">
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-rose-300">Server reset</h3>
            <p className="mb-3 text-xs text-slate-400">
                Resets EVERY player on this server: refetch Riot details, reseed MMR/RD, zero the W/L
                record. Discord links and match history are kept. Runs one player at a time and paces the
                Riot calls to respect the API limit. You can cancel midway (players already done stay reset).
            </p>
            {progress ? (
                <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm text-amber-300">
                        Resetting {progress.done}/{progress.total}: {progress.current}...
                    </span>
                    <button
                        type="button"
                        className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-400"
                        onClick={cancel}
                    >
                        Cancel
                    </button>
                </div>
            ) : (
                <button
                    type="button"
                    className="rounded-lg border border-rose-800/60 px-4 py-2 text-sm font-medium text-rose-300 transition hover:border-rose-600 disabled:opacity-50"
                    disabled={players.length === 0}
                    onClick={run}
                >
                    ♻️ Reset ALL players
                </button>
            )}
            {report && <ResetReport lines={report} />}
        </div>
    );
}
