import { Client, Events, GatewayIntentBits, type Guild } from 'discord.js';
import { apiPurgeServer } from './api.js';
import { pollCommandQueue } from './commandQueue.js';
import { registerCommandsForGuild, registerCommandsForGuilds } from './discord/registerCommands.js';
import { handleInteraction, removeChatFromCommandsChannel } from './interactions.js';
import { startMemoryLog } from './memoryLog.js';
import { updatePresence } from './presence.js';
import { forgetGuild, sweepAllGuilds } from './sweep.js';

const SWEEP_INTERVAL_MS = 60_000;
const QUEUE_POLL_INTERVAL_MS = 5_000;

async function startWork(client: Client<true>): Promise<void> {
    console.log(`[bot] logged in as ${client.user.tag}`);
    try {
        const guildIds = [...client.guilds.cache.keys()];
        const n = await registerCommandsForGuilds(guildIds);
        console.log(`[bot] registered ${n} slash command(s) across ${guildIds.length} guild(s)`);
    } catch (err) {
        console.error('[bot] command registration failed:', err);
    }
    updatePresence(client, 0, 0);
    void sweepAllGuilds(client);
    setInterval(() => void sweepAllGuilds(client), SWEEP_INTERVAL_MS);
    setInterval(() => void pollCommandQueue(client), QUEUE_POLL_INTERVAL_MS);
    startMemoryLog();
}

async function welcomeGuild(guild: Guild): Promise<void> {
    try {
        await registerCommandsForGuild(guild.id);
        console.log(`[bot] joined ${guild.name}, commands registered. An admin should run /setup password:<...>`);
    } catch (err) {
        console.error(`[bot] command registration failed for new guild ${guild.name}:`, err);
    }
}

async function purgeGuild(guild: Guild): Promise<void> {
    forgetGuild(guild.id);
    try {
        await apiPurgeServer(guild.id);
        console.log(`[bot] left ${guild.name ?? guild.id}, purged its data`);
    } catch (err) {
        console.error(`[bot] purge failed for ${guild.id}:`, (err as Error).message);
    }
}

export function createClient(): Client {
    const client = new Client({
        intents: [
            GatewayIntentBits.Guilds,
            GatewayIntentBits.GuildVoiceStates,
            GatewayIntentBits.GuildMembers,
            GatewayIntentBits.GuildMessages,
        ],
    });
    client.once(Events.ClientReady, startWork);
    client.on(Events.GuildCreate, welcomeGuild);
    client.on(Events.GuildDelete, purgeGuild);
    client.on(Events.MessageCreate, removeChatFromCommandsChannel);
    client.on(Events.InteractionCreate, handleInteraction);
    //Without a listener, Node stops the program on an error event
    client.on(Events.Error, (err) => console.error('[bot] Discord error:', err));
    return client;
}
