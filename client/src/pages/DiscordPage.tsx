import { useQuery } from '@tanstack/react-query';
import { getMatches } from '../api/client';
import { CommandLog } from '../components/discord/CommandLog';
import { MatchRemote } from '../components/discord/MatchRemote';
import { useBotCommands } from '../components/discord/useBotCommands';
import { Card } from '../components/ui';
import { usePrivileged } from '../lib/usePrivileged';

function AdminsOnly() {
    return (
        <Card>
            <p className="text-sm text-slate-400">
                The Discord tab is for admins. Connect with your server key and admin password (top right)
                to drive the bot from here.
            </p>
        </Card>
    );
}

function Intro({ notice }: { notice: string | null }) {
    return (
        <Card>
            <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-indigo-300">Discord remote</h2>
            <p className="text-xs text-slate-500">
                Every /match command as a button, no typing in Discord needed. The bot executes the action in
                your server (channels, moves, MMR) and reports back below. Admin actions skip lobby votes.
            </p>
            {notice && <p className="mt-2 text-sm text-amber-300">{notice}</p>}
        </Card>
    );
}

export default function DiscordPage() {
    const privileged = usePrivileged();
    const { data: matches = [] } = useQuery({ queryKey: ['matches'], queryFn: getMatches, enabled: privileged });
    const { commands, notice, enqueue } = useBotCommands(privileged);

    if (!privileged) return <AdminsOnly />;

    const open = matches.filter((m) => m.status === 'pending' || m.status === 'inProgress');
    return (
        <div className="space-y-6">
            <Intro notice={notice} />
            <section className="space-y-3">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-amber-400">
                    Open matches ({open.length})
                </h2>
                {open.length === 0 && (
                    <Card><span className="text-slate-500">No proposed or in-progress matches. Build one in the Team Builder.</span></Card>
                )}
                {open.map((m) => (
                    <MatchRemote
                        key={m._id}
                        match={m}
                        busy={enqueue.isPending}
                        onAction={(action, winner) => enqueue.mutate({ action, matchId: m._id, winner })}
                    />
                ))}
            </section>
            <section className="space-y-3">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Command log</h2>
                <Card>
                    <CommandLog commands={commands} />
                </Card>
            </section>
        </div>
    );
}
