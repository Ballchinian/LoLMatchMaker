import type { Player } from '../../api/types';
import { usePrivileged } from '../../lib/usePrivileged';
import { DiscordUnlink } from '../DiscordUnlink';
import { MmrEditor } from '../MmrEditor';
import { RankBadge } from '../RankBadge';
import { DeletePlayer, PlayerReset } from '../ResetControls';
import { RolesEditor } from '../RolesEditor';
import { TagEditor } from '../TagEditor';

function recordOf({ source, region, wins, losses, gamesPlayed }: Player): string {
    const winRate = gamesPlayed > 0 ? ` · ${Math.round((wins / gamesPlayed) * 100)}% WR` : '';
    return `${source === 'riot' ? region.toUpperCase() : 'manual'} · ${wins}W ${losses}L${winRate} · ${gamesPlayed} games`;
}

function Rating({ player }: { player: Player }) {
    return (
        <div className="w-16 text-right">
            <p className="text-xs text-slate-400">MMR</p>
            <p className="font-bold text-indigo-300">{player.effectiveMmr}</p>
            <p className="text-[11px] text-slate-400" title="Rating uncertainty (±): lower = more settled">±{player.rd}</p>
        </div>
    );
}

function AdminControls({ player }: { player: Player }) {
    return (
        <>
            <RolesEditor player={player} />
            <MmrEditor player={player} />
            <DiscordUnlink player={player} />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <PlayerReset player={player} />
                <DeletePlayer player={player} />
            </div>
        </>
    );
}

export function RosterRow({
    player,
    position,
    allTags,
    onOpenHistory,
}: {
    player: Player;
    position: number;
    allTags: string[];
    onOpenHistory: () => void;
}) {
    const privileged = usePrivileged();
    return (
        <div className="px-5 py-3">
            <div className="flex items-center gap-4">
                <span className="w-6 text-center text-sm text-slate-400">{position}</span>
                <div className="flex-1">
                    <button
                        type="button"
                        onClick={onOpenHistory}
                        className="font-medium text-white hover:text-indigo-300"
                        title="View match history"
                    >
                        {player.displayName}
                    </button>
                    <p className="text-xs text-slate-400">{recordOf(player)}</p>
                </div>
                <RankBadge rank={player.rank} size="sm" />
                <Rating player={player} />
            </div>
            <div className="mt-2 space-y-1 pl-10">
                <TagEditor player={player} allTags={allTags} readOnly={!privileged} />
                {privileged && <AdminControls player={player} />}
            </div>
        </div>
    );
}
