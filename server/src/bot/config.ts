import { z } from 'zod';
import { env } from '../config/env.js';

const schema = z.object({
    DISCORD_TOKEN: z.string().min(1, 'DISCORD_TOKEN is required'),
    DISCORD_CLIENT_ID: z.string().min(1, 'DISCORD_CLIENT_ID is required'),

    ADMIN_ROLE_NAME: z.string().default('Match Admin'),
    INHOUSE_CATEGORY: z.string().default('Inhouse'),
    LOBBY_CHANNEL_NAME: z.string().default('Lobby'),

    LINKED_ROLE_NAME: z.string().default('Linked'),
    COMMANDS_CHANNEL_NAME: z.string().optional(),

    INFO_CHANNEL_NAME: z.string().default('info'),
    WEBSITE_URL: z.string().default('https://lolmatchmaker.netlify.app/build'),

    BOT_TOKEN: z.string().min(1, 'BOT_TOKEN is required'),
});

const parsed = schema.parse(process.env);

export const config = {
    ...parsed,
    API_BASE_URL: `http://127.0.0.1:${env.PORT}/api`,
    COMMANDS_CHANNEL_NAME: parsed.COMMANDS_CHANNEL_NAME ?? 'commands',
};
