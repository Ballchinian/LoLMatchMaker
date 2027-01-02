//bot/config reads these once as it loads, so import this file before anything from src/bot
Object.assign(process.env, { DISCORD_TOKEN: 'test', DISCORD_CLIENT_ID: 'test', BOT_TOKEN: 'test' });
