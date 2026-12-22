import type { MatchRecord } from '../../api/types';
import { Card } from '../ui';
import { OpenMatchActions } from './OpenMatchActions';
import { StatusBadge } from './shared';
import { TeamSide } from './TeamSide';

function Report({ reportedBy, proposedWinner }: MatchRecord) {
    if (!reportedBy && !proposedWinner) return null;
    return (
        <p className="mt-3 text-xs text-slate-400">
            {reportedBy ? (
                <>
                    Reported by <span className="text-slate-200">{reportedBy}</span>
                </>
            ) : (
                'Reported anonymously'
            )}
            {proposedWinner && (
                <>
                    {' '}· claims <span className="text-amber-300">Team {proposedWinner}</span> won
                </>
            )}
        </p>
    );
}

export function OpenMatchCard({ match }: { match: MatchRecord }) {
    return (
        <Card className="border-amber-700/40">
            <div className="mb-3 flex items-center justify-between text-xs">
                <span className="flex items-center gap-2">
                    {match.status === 'inProgress' ? (
                        <StatusBadge tone="border-sky-700/50 bg-sky-900/30 text-sky-300">In game</StatusBadge>
                    ) : (
                        <StatusBadge tone="border-amber-700/50 bg-amber-900/30 text-amber-300">Pending</StatusBadge>
                    )}
                    {match.name && <span className="font-semibold text-slate-200">{match.name}</span>}
                </span>
                <span className="text-slate-500">
                    created {new Date(match.createdAt).toLocaleString()} · by {match.createdByActor}
                </span>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
                <TeamSide team={match.teamA} label="Team A" highlight="border-sky-700/40 bg-slate-950/40" />
                <TeamSide team={match.teamB} label="Team B" highlight="border-rose-700/40 bg-slate-950/40" />
            </div>
            <Report {...match} />
            <OpenMatchActions match={match} />
        </Card>
    );
}
