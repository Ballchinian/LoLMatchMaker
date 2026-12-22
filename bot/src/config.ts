import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
    DISCORD_TOKEN: z.string().min(1, 'DISCORD_TOKEN is required'),
    DISCORD_CLIENT_ID: z.string().min(1, 'DISCORD_CLIENT_ID is required'),
    //Only the standalone register script needs this
    DISCORD_GUILD_ID: z.string().optional(),

    ADMIN_ROLE_NAME: z.string().default('Match Admin'),
    INHOUSE_CATEGORY: z.string().default('Inhouse'),
    LOBBY_CHANNEL_NAME: z.string().default('Lobby'),

    LINKED_ROLE_NAME: z.string().default('Linked'),
    COMMANDS_CHANNEL_NAME: z.string().optional(),

    INFO_CHANNEL_NAME: z.string().default('info'),
    WEBSITE_URL: z.string().default('https://lolmatchmaker.netlify.app/build'),

    API_BASE_URL: z.url().default('http://localhost:4000/api'),
    BOT_TOKEN: z.string().min(1, 'BOT_TOKEN is required (must match the backend)'),
});

const parsed = schema.parse(process.env);

export const config = {
    ...parsed,
    COMMANDS_CHANNEL_NAME: parsed.COMMANDS_CHANNEL_NAME ?? 'commands',
};
