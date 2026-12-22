import type { RosterEntry } from '../../api/types';

function RatingChange({ entry }: { entry: RosterEntry }) {
    if (entry.before == null || entry.after == null) {
        return <span className="text-slate-500">{entry.mmrAtCreate}</span>;
    }
    const gained = (entry.delta ?? 0) >= 0;
    return (
        <span className="flex items-center gap-2">
            <span className="text-slate-500">
                {entry.before}→{entry.after}
            </span>
            <span className={gained ? 'font-semibold text-emerald-400' : 'font-semibold text-rose-400'}>
                {gained ? `+${entry.delta}` : entry.delta}
            </span>
        </span>
    );
}

export function TeamSide({ team, label, highlight }: { team: RosterEntry[]; label: string; highlight: string }) {
    const avg = team.length ? Math.round(team.reduce((s, e) => s + (e.after ?? e.mmrAtCreate), 0) / team.length) : 0;
    return (
        <div className={`flex-1 rounded-xl border p-3 ${highlight}`}>
            <p className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-slate-400">
                <span>{label}</span>
                <span className="text-indigo-300">avg {avg}</span>
            </p>
            <ul className="space-y-1">
                {team.map((e) => (
                    <li key={e.player} className="flex items-center justify-between text-sm">
                        <span className="text-slate-200">{e.displayName}</span>
                        <RatingChange entry={e} />
                    </li>
                ))}
            </ul>
        </div>
    );
}
