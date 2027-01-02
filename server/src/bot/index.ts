import type { Client } from 'discord.js';
import { createClient } from './client.js';
import { config } from './config.js';
import { logIn } from './login.js';

//Returns what ends the Discord connection
export function startBot(): () => Promise<void> {
    let client: Client | undefined;
    void logIn(async () => {
        client = createClient();
        await client.login(config.DISCORD_TOKEN);
        return client;
    });
    return async () => client?.destroy();
}
