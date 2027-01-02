import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),

  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/lol-matchmaker'),

  //With both blank, anyone can make changes
  ADMIN_TOKEN: z.string().optional().default(''),
  BOT_TOKEN: z.string().optional().default(''),

  //Blank leaves the Discord bot off; bot/config holds its other settings
  DISCORD_TOKEN: z.string().optional().default(''),

  //Falls back to the two tokens above, then to a random secret, which ends every login on restart
  AUTH_SECRET: z.string().optional().default(''),

  //How many reverse proxies sit in front; too low, and the rate limiter counts every visitor as one address
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),

  //0 means unlimited
  MAX_SERVERS: z.coerce.number().int().min(0).default(0),

  //0 turns either of these off
  REAP_INACTIVE_DAYS: z.coerce.number().int().min(0).default(120),
  REVERSED_PRUNE_DAYS: z.coerce.number().int().min(0).default(30),

  NODE_ENV: z.string().optional().default('development'),

  RIOT_API_KEY: z.string().optional().default(''),
  RIOT_REGION: z.enum(['americas', 'europe', 'asia', 'sea']).default('europe'),
  RIOT_PLATFORM: z
    .enum([
      'na1', 'br1', 'la1', 'la2',
      'euw1', 'eun1', 'tr1', 'ru',
      'kr', 'jp1',
      'oc1', 'ph2', 'sg2', 'th2', 'tw2', 'vn2',
    ])
    .default('euw1'),
  //One Riot call each; about 30 are needed to tell a one-trick from a diverse player
  RIOT_RECENT_MATCH_COUNT: z.coerce.number().int().min(0).max(30).default(30),
});

export const env = envSchema.parse(process.env);

export const riotEnabled = env.RIOT_API_KEY.trim().length > 0;

export const writesProtected =
  env.ADMIN_TOKEN.trim().length > 0 || env.BOT_TOKEN.trim().length > 0;

export const isProduction = env.NODE_ENV.toLowerCase() === 'production';
