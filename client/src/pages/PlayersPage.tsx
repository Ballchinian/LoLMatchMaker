import { useQuery } from '@tanstack/react-query';
import { getHealth } from '../api/client';
import { ManualAdd } from '../components/players/ManualAdd';
import { RiotSearch } from '../components/players/RiotSearch';
import { Roster } from '../components/players/Roster';
import { ServerReset } from '../components/players/ServerReset';
import { Card } from '../components/ui';
import { usePrivileged } from '../lib/usePrivileged';

function RiotDisabled() {
    return (
        <Card className="border-amber-700/40 bg-amber-950/20">
            <p className="text-sm text-amber-300">
                Riot search is disabled. No API key configured on the server. Add one to
                <span className="font-mono"> server/.env</span> (RIOT_API_KEY) to enable it. You can still
                add players manually.
            </p>
        </Card>
    );
}

function HowToJoin() {
    return (
        <Card className="border-slate-700/60">
            <p className="text-sm text-slate-400">
                To add yourself, run <span className="font-mono">/link</span> in the Discord server (type your
                Riot ID to create &amp; link). Unlock admin (top-right) to add players here. Anyone can browse
                the roster and build teams.
            </p>
        </Card>
    );
}

export default function PlayersPage() {
    const { data: health } = useQuery({ queryKey: ['health'], queryFn: getHealth, staleTime: 30_000 });
    const privileged = usePrivileged();

    return (
        <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
            <div className="space-y-5">
                {privileged ? (
                    <>
                        {health?.riot === 'disabled' ? <RiotDisabled /> : <RiotSearch />}
                        <ManualAdd />
                        <ServerReset />
                    </>
                ) : (
                    <HowToJoin />
                )}
            </div>
            <Roster />
        </div>
    );
}
