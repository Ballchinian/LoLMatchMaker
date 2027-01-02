import { createClient } from './client.js';
import { config } from './config.js';
import { logIn } from './login.js';

void logIn(async () => {
    const client = createClient();
    await client.login(config.DISCORD_TOKEN);
    return client;
});
