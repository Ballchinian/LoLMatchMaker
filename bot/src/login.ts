import { type Client, DiscordjsError, DiscordjsErrorCodes } from 'discord.js';

const RETRY_MS = 60_000;

function isRefusedToken(err: unknown): boolean {
    return err instanceof DiscordjsError && err.code === DiscordjsErrorCodes.TokenInvalid;
}

//Each attempt needs a new client, because discord.js destroys the one that failed
export async function logIn(connect: () => Promise<Client>): Promise<Client | null> {
    for (;;) {
        try {
            return await connect();
        } catch (err) {
            if (isRefusedToken(err)) {
                console.error('[bot] Discord refused DISCORD_TOKEN, so the bot stays off until it is corrected');
                return null;
            }
            console.error('[bot] login failed, trying again in a minute:', (err as Error).message);
        }
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
}
