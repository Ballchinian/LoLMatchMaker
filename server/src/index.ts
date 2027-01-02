import type { Server } from 'node:http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { env, isProduction, riotEnabled, writesProtected } from './config/env';
import { connectDB, isDbConnected } from './db/connect';
import { notFound, errorHandler } from './middleware/errors';
import { requireDb } from './middleware/requireDb';
import { resolveScope } from './middleware/auth';
import { startMemoryLog } from './services/memoryLog';
import { startReaper } from './services/reaper';
import authRouter from './routes/auth';
import playersRouter from './routes/players';
import teamsRouter from './routes/teams';
import matchesRouter from './routes/matches';
import serversRouter from './routes/servers';
import botCommandsRouter from './routes/botCommands';

const app = express();

//Without this the rate limiter would see only the proxy, and all visitors would share one limit
app.set('trust proxy', env.TRUST_PROXY);

app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: '256kb' }));

app.use(
  '/api/',
  rateLimit({
    windowMs: 60_000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    db: isDbConnected() ? 'connected' : 'disconnected',
    riot: riotEnabled ? 'enabled' : 'disabled',
    writeProtection: writesProtected ? 'on' : 'off',
  });
});

app.use('/api/auth', authRouter);
app.use('/api/servers', requireDb, serversRouter);
app.use('/api/players', requireDb, resolveScope, playersRouter);
app.use('/api/teams', requireDb, resolveScope, teamsRouter);
app.use('/api/matches', requireDb, resolveScope, matchesRouter);
app.use('/api/bot-commands', requireDb, resolveScope, botCommandsRouter);

app.use(notFound);
app.use(errorHandler);

let stopBot = async (): Promise<void> => undefined;

async function startDiscordBot(): Promise<void> {
  if (!env.DISCORD_TOKEN) {
    console.log('[bot] off: DISCORD_TOKEN is not set');
    return;
  }
  try {
    const { startBot } = await import('./bot/index.js');
    stopBot = startBot();
  } catch (err) {
    console.error('[bot] could not start:', (err as Error).message);
  }
}

//Railway sends SIGTERM to the old copy on a deploy, and until it leaves Discord both would answer commands
function stopOnSignal(server: Server): void {
  process.once('SIGTERM', async () => {
    console.log('[server] stopping');
    await stopBot().catch((err: Error) => console.error('[bot] could not disconnect:', err.message));
    server.close(() => process.exit(0));
    server.closeIdleConnections();
  });
}

async function start(): Promise<void> {
  if (isProduction && !writesProtected) {
    console.error(
      '[boot] FATAL: NODE_ENV=production but no ADMIN_TOKEN/BOT_TOKEN set. Refusing to start in open mode.',
    );
    process.exit(1);
  }

  try {
    await connectDB();
    startReaper();
  } catch (err) {
    console.error('[boot] could not connect to MongoDB:', (err as Error).message);
    console.error('[boot] starting anyway. Set MONGODB_URI in server/.env and restart.');
  }

  const server = app.listen(env.PORT, () => {
    console.log(`[server] listening on http://localhost:${env.PORT}`);
    console.log(`[server] CORS origin: ${env.CLIENT_ORIGIN}`);
    console.log(`[server] Riot search: ${riotEnabled ? 'enabled' : 'disabled (set RIOT_API_KEY)'}`);
    if (writesProtected) {
      console.log('[server] write protection: ON (admin/bot token required for writes)');
    } else {
      console.warn(
        '[server] ⚠ write protection: OFF. Anyone can inject/tag/record. Set ADMIN_TOKEN before sharing!',
      );
    }
    startMemoryLog();
    void startDiscordBot();
  });
  stopOnSignal(server);
}

void start();
