import type { Client } from 'discord.js';
import { createClient } from './client.js';
import { config } from './config.js';
import { logIn } from './login.js';

let client: Client | undefined;

export function startBot(): void {
    void logIn(async () => {
        client = createClient();
        await client.login(config.DISCORD_TOKEN);
        return client;
    });
}
