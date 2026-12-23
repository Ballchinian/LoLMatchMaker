import { Client, Events, GatewayIntentBits } from 'discord.js';
import { apiPurgeServer } from './api.js';
import { pollCommandQueue } from './commandQueue.js';
import { config } from './config.js';
import { registerCommandsForGuild, registerCommandsForGuilds } from './discord/registerCommands.js';
import { handleInteraction, removeChatFromCommandsChannel } from './interactions.js';
import { startMemoryLog } from './memoryLog.js';
import { updatePresence } from './presence.js';
import { forgetGuild, sweepAllGuilds } from './sweep.js';

const SWEEP_INTERVAL_MS = 60_000;
const QUEUE_POLL_INTERVAL_MS = 5_000;

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
    ],
});

client.once(Events.ClientReady, async (c) => {
    console.log(`[bot] logged in as ${c.user.tag}`);
    try {
        const guildIds = [...c.guilds.cache.keys()];
        const n = await registerCommandsForGuilds(guildIds);
        console.log(`[bot] registered ${n} slash command(s) across ${guildIds.length} guild(s)`);
    } catch (err) {
        console.error('[bot] command registration failed:', err);
    }
    updatePresence(c, 0, 0);
    void sweepAllGuilds(c);
    setInterval(() => void sweepAllGuilds(c), SWEEP_INTERVAL_MS);
    setInterval(() => void pollCommandQueue(c), QUEUE_POLL_INTERVAL_MS);
    startMemoryLog();
});

client.on(Events.GuildCreate, async (guild) => {
    try {
        await registerCommandsForGuild(guild.id);
        console.log(`[bot] joined ${guild.name}, commands registered. An admin should run /setup password:<...>`);
    } catch (err) {
        console.error(`[bot] command registration failed for new guild ${guild.name}:`, err);
    }
});

client.on(Events.GuildDelete, async (guild) => {
    forgetGuild(guild.id);
    try {
        await apiPurgeServer(guild.id);
        console.log(`[bot] left ${guild.name ?? guild.id}, purged its data`);
    } catch (err) {
        console.error(`[bot] purge failed for ${guild.id}:`, (err as Error).message);
    }
});

client.on(Events.MessageCreate, removeChatFromCommandsChannel);
client.on(Events.InteractionCreate, handleInteraction);

client.login(config.DISCORD_TOKEN);
