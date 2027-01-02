import type { Client, Guild } from 'discord.js';
import { apiGetMatches, apiStopMatch, type ApiMatch } from './api.js';
import { config } from './config.js';
import { fetchCommandThreads, findCommandsChannel } from './discord/matchThreads.js';
import { sweepOrphanedChannels } from './discord/voice.js';
import { closeMatchVotes } from './discord/votes.js';
import { matchLabel } from './matchLabel.js';
import { updatePresence } from './presence.js';

const MATCH_MAX_AGE_MS = 2 * 60 * 60 * 1000;

const announcedByGuild = new Map<string, Set<string>>();

export function forgetGuild(guildId: string): void {
    announcedByGuild.delete(guildId);
}

async function announce(guild: Guild, content: string): Promise<void> {
    await findCommandsChannel(guild)?.send(content).catch(() => undefined);
}

function adminMention(guild: Guild): string {
    const role = guild.roles.cache.find((r) => r.name === config.ADMIN_ROLE_NAME);
    return role ? `<@&${role.id}>` : `**${config.ADMIN_ROLE_NAME}s**`;
}

async function announceNewMatches(guild: Guild, matches: ApiMatch[]): Promise<void> {
    const known = announcedByGuild.get(guild.id);
    announcedByGuild.set(guild.id, new Set(matches.map((m) => m._id)));
    //After a restart nothing is known yet, and announcing the whole backlog would ping the admins again
    if (!known) return;
    for (const m of matches) {
        if (known.has(m._id) || m.status !== 'pending') continue;
        const by = m.reportedBy ? ` by **${m.reportedBy}**` : '';
        await announce(
            guild,
            `📥 ${adminMention(guild)}: new match proposed${by}: **${matchLabel(m)}** ` +
                `(${m.teamA.length}v${m.teamB.length}). Start it with \`/match setup\`.`,
        );
    }
}

function isOverdue(match: ApiMatch): boolean {
    if (match.status !== 'inProgress') return false;
    return Date.now() - Date.parse(match.startedAt || match.createdAt) >= MATCH_MAX_AGE_MS;
}

async function expireOverdueMatches(guild: Guild, matches: ApiMatch[]): Promise<void> {
    for (const m of matches.filter(isOverdue)) {
        const label = matchLabel(m);
        try {
            await apiStopMatch(guild.id, m._id);
            m.status = 'pending';
            closeMatchVotes(m._id, `**${label}** expired after 2 hours.`);
            await announce(
                guild,
                `⏱️ **${label}** has been in progress for over 2 hours. It expired back to **proposed**. ` +
                    `Channels are being cleaned up; \`/match setup\` to play it, \`/match confirm\` if it actually finished, or \`/match delete\` to drop it.`,
            );
        } catch (err) {
            console.error('[sweep] expire failed:', err);
        }
    }
}

async function sweepOrphanedThreads(guild: Guild, activeLabels: Set<string>): Promise<void> {
    for (const thread of await fetchCommandThreads(guild)) {
        const label = thread.name.match(/^💬 (.+): match chat$/u)?.[1];
        if (!label || activeLabels.has(label)) continue;
        await thread.delete().catch(() => undefined);
    }
}

async function sweepGuild(guild: Guild, matches: ApiMatch[]): Promise<{ inProgress: number; proposed: number }> {
    await expireOverdueMatches(guild, matches);
    await announceNewMatches(guild, matches);

    const active = new Set(matches.filter((m) => m.status === 'inProgress').map(matchLabel));
    await sweepOrphanedThreads(guild, active);
    const removed = await sweepOrphanedChannels(guild, active);
    if (removed > 0) {
        console.log(`[sweep] removed ${removed} channel(s) for non-active matches in ${guild.name}`);
    }
    return { inProgress: active.size, proposed: matches.filter((m) => m.status === 'pending').length };
}

//The website can cancel, confirm or delete a match without telling the bot, so its channels are checked here
export async function sweepAllGuilds(client: Client): Promise<void> {
    let inProgress = 0;
    let proposed = 0;
    for (const guild of client.guilds.cache.values()) {
        //With the API unreachable every match would look finished, so its channels must stay
        const matches = await apiGetMatches(guild.id).catch(() => null);
        if (!matches) continue;
        try {
            const counts = await sweepGuild(guild, matches);
            inProgress += counts.inProgress;
            proposed += counts.proposed;
        } catch (err) {
            console.error('[sweep]', err);
        }
    }
    updatePresence(client, inProgress, proposed);
}
