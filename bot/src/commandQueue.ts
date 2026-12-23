import type { Client } from 'discord.js';
import {
    apiClaimNextBotCommand,
    apiCompleteBotCommand,
    apiGetMatches,
    apiGetPlayers,
    type ApiBotCommand,
} from './api.js';
import { performAction } from './commands/matchActions.js';
import { runCleanup } from './discord/matchTeardown.js';
import { closeMatchVotes } from './discord/votes.js';

const ENDS_VOTES: ApiBotCommand['action'][] = ['confirm', 'delete', 'cleanup'];

let busy = false;

async function runCommand(client: Client, guildId: string, cmd: ApiBotCommand): Promise<string> {
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return '❌ The bot is no longer in that server.';

    const match = (await apiGetMatches(guild.id)).find((m) => m._id === cmd.match);
    if (match) {
        const players = await apiGetPlayers(guild.id);
        if (ENDS_VOTES.includes(cmd.action)) {
            closeMatchVotes(match._id, `Vote closed, an admin ran ${cmd.action} from the website.`);
        }
        return performAction(guild, cmd.action, match, players, cmd.winner);
    }
    if (cmd.action !== 'cleanup') return `❌ Match ${cmd.matchLabel} no longer exists.`;
    //A match deleted on the website still has channels here, and its label is enough to find them
    closeMatchVotes(cmd.match, 'Vote closed, the match was handled from the website.');
    return runCleanup(guild, cmd.matchLabel, []);
}

export async function pollCommandQueue(client: Client): Promise<void> {
    if (busy) return;
    busy = true;
    try {
        const cmd = await apiClaimNextBotCommand().catch(() => null);
        if (!cmd?.guildId) return;
        const result = await runCommand(client, cmd.guildId, cmd).catch((err: Error) => `❌ ${err.message}`);
        console.log(`[queue] ${cmd.action} ${cmd.matchLabel} (guild ${cmd.guildId}): ${result.split('\n')[0]}`);
        await apiCompleteBotCommand(cmd.guildId, cmd._id, !result.startsWith('❌'), result).catch(() => undefined);
    } finally {
        busy = false;
    }
}
