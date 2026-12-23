import { ThreadAutoArchiveDuration, type Guild, type TextChannel } from 'discord.js';
import { config } from '../config.js';
import { findTextChannel } from './setupChannels.js';

export function matchThreadName(label: string): string {
    return `💬 ${label}: match chat`;
}

export function findCommandsChannel(guild: Guild): TextChannel | undefined {
    return findTextChannel(guild, config.COMMANDS_CHANNEL_NAME);
}

//Fetched rather than read from the cache, which is empty after a bot restart
export async function fetchCommandThreads(guild: Guild) {
    const channel = findCommandsChannel(guild);
    if (!channel) return [];
    const active = await channel.threads.fetchActive().catch(() => null);
    return active ? [...active.threads.values()] : [...channel.threads.cache.values()];
}

export async function ensureMatchThread(guild: Guild, label: string): Promise<void> {
    const channel = findCommandsChannel(guild);
    if (!channel) return;
    const name = matchThreadName(label);
    const threads = await fetchCommandThreads(guild);
    if (threads.some((t) => t.name === name)) return;
    await channel.threads
        .create({
            name,
            autoArchiveDuration: ThreadAutoArchiveDuration.OneDay,
            reason: 'Match Maker: in-progress match chat',
        })
        .catch(() => undefined);
}

export async function deleteMatchThread(guild: Guild, label: string): Promise<void> {
    const name = matchThreadName(label);
    const threads = (await fetchCommandThreads(guild)).filter((t) => t.name === name);
    for (const t of threads) await t.delete().catch(() => undefined);
}
