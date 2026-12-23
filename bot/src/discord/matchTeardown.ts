import type { Guild } from 'discord.js';
import { deleteMatchThread } from './matchThreads.js';
import { deleteChannels, ensureLobbyChannel, findMatchChannels, moveMembers, type DeleteResult } from './voice.js';

async function returnToLobby(guild: Guild, memberIds: string[], label: string): Promise<number> {
    const lobby = await ensureLobbyChannel(guild).catch((err) => {
        console.warn(`[teardown] ${label}: no Lobby and couldn't create one:`, err instanceof Error ? err.message : err);
        return null;
    });
    return lobby ? moveMembers(guild, memberIds, lobby.id) : 0;
}

export async function teardown(
    guild: Guild,
    memberIds: string[],
    label: string,
): Promise<DeleteResult & { moved: number }> {
    const { all } = findMatchChannels(guild, label);
    if (all.length === 0) {
        await deleteMatchThread(guild, label);
        console.log(`[teardown] ${label} in ${guild.name}: no match channels found`);
        return { deleted: 0, errors: [], moved: 0 };
    }
    //Discord disconnects anyone still in a deleted channel, spectators included
    const present = all.flatMap((channel) => [...channel.members.keys()]);
    const moved = await returnToLobby(guild, [...new Set([...memberIds, ...present])], label);
    await deleteMatchThread(guild, label);
    const result = await deleteChannels(
        guild,
        all.map((c) => c.id),
    );
    console.log(`[teardown] ${label} in ${guild.name}: moved ${moved} member(s) to Lobby, deleted ${result.deleted}/${all.length} channel(s)`);
    return { ...result, moved };
}

export function withErrors(base: string, errors: string[]): string {
    if (errors.length === 0) return base;
    return `${base}\n⚠️ Couldn't delete ${errors.length} channel(s): ${errors.join('; ')}`;
}

export async function runCleanup(guild: Guild, label: string, memberIds: string[]): Promise<string> {
    const { moved, deleted, errors } = await teardown(guild, memberIds, label);
    return withErrors(`✔️ Cleaned up **${label}**: returned ${moved} member(s) to Lobby, removed ${deleted} channel(s).`, errors);
}
