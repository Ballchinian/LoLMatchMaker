import type { BotCommandRecord } from '../../api/types';
import { ACTION_LABEL } from './actionLabels';

const STATUS_BADGE: Record<BotCommandRecord['status'], string> = {
    queued: 'border-amber-700/50 bg-amber-900/30 text-amber-300',
    running: 'border-sky-700/50 bg-sky-900/30 text-sky-300',
    done: 'border-emerald-700/50 bg-emerald-900/30 text-emerald-300',
    error: 'border-rose-700/50 bg-rose-900/30 text-rose-300',
};

function LogEntry({ command }: { command: BotCommandRecord }) {
    const { status, action, winner, matchLabel, createdAt, result } = command;
    return (
        <li className="rounded-lg border border-slate-800 bg-slate-950/40 px-3 py-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${STATUS_BADGE[status]}`}>
                    {status}
                </span>
                <span className="text-slate-200">
                    {ACTION_LABEL[action]}
                    {winner ? ` (Team ${winner})` : ''} · <span className="font-semibold">{matchLabel}</span>
                </span>
                <span className="ml-auto text-xs text-slate-500">{new Date(createdAt).toLocaleTimeString()}</span>
            </div>
            {result && <p className="mt-1 whitespace-pre-wrap text-xs text-slate-400">{result}</p>}
        </li>
    );
}

export function CommandLog({ commands }: { commands: BotCommandRecord[] }) {
    if (commands.length === 0) {
        return <p className="text-sm text-slate-500">No commands sent yet. Actions you run appear here with the bot's response.</p>;
    }
    return (
        <ul className="space-y-2">
            {commands.map((c) => <LogEntry key={c._id} command={c} />)}
        </ul>
    );
}
