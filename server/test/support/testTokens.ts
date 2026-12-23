export const ADMIN = 'test-admin';
export const BOT = 'test-bot';

//config/env reads these once as it loads, so import this file before anything from src
Object.assign(process.env, { ADMIN_TOKEN: ADMIN, BOT_TOKEN: BOT, RIOT_API_KEY: '' });
