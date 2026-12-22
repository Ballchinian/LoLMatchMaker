import { Router, type Request } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { Server } from '../models/Server';
import { Player } from '../models/Player';
import { Match } from '../models/Match';
import { BotCommand } from '../models/BotCommand';
import { signServerToken, verifyPassword } from '../services/passwords';
import { registerServer, registrationSchema } from '../services/serverRegistration';
import { ApiError, asyncHandler } from '../middleware/errors';
import { isGlobalActor, requireWriter } from '../middleware/auth';

export const serversRouter = Router();

/** Brute-forcing a server password or key gets slow fast. */
const loginLimiter = rateLimit({ windowMs: 60_000, max: 10, standardHeaders: true, legacyHeaders: false });

/*
    Per-server-key login lockout (defence in depth on top of the IP limiter,
    which a botnet can dodge): too many wrong passwords for ONE key locks that
    key briefly regardless of source IP. In-memory (single instance); cleared on
    a correct login.
*/
const LOCK_THRESHOLD = 8;
const LOCK_MS = 15 * 60_000;
const failures = new Map<string, { count: number; until: number }>();

function lockState(key: string): { locked: boolean; retryMs: number } {
  const f = failures.get(key);
  if (!f) return { locked: false, retryMs: 0 };
  if (f.until > Date.now()) return { locked: true, retryMs: f.until - Date.now() };
  return { locked: false, retryMs: 0 };
}
function noteFailure(key: string): void {
  const f = failures.get(key) ?? { count: 0, until: 0 };
  f.count += 1;
  if (f.count >= LOCK_THRESHOLD) {
    f.until = Date.now() + LOCK_MS;
    f.count = 0;
  }
  failures.set(key, f);
}

serversRouter.post(
  '/register',
  requireWriter,
  asyncHandler(async (req, res) => {
    if (!isGlobalActor(req)) {
      throw new ApiError(403, 'Only the bot may register servers.');
    }
    const request = registrationSchema.parse(req.body);
    const { serverKey, created } = await registerServer(request);
    if (created) {
      res.status(201).json({ serverKey, created });
    } else {
      res.json({ serverKey, created, rotatedKey: Boolean(request.rotateKey) });
    }
  }),
);

/**
 * DELETE /api/servers/:guildId: purge a server and ALL its data (the bot calls
 * this when it's kicked; the reaper calls it for dead servers). Global/bot only.
 */
serversRouter.delete(
  '/:guildId',
  requireWriter,
  asyncHandler(async (req, res) => {
    if (!isGlobalActor(req)) throw new ApiError(403, 'Only the bot may purge servers.');
    const guildId = req.params.guildId;
    const [players, matches, commands] = await Promise.all([
      Player.deleteMany({ guildId }).exec(),
      Match.deleteMany({ guildId }).exec(),
      BotCommand.deleteMany({ guildId }).exec(),
      Server.deleteOne({ guildId }).exec(),
    ]);
    res.json({
      ok: true,
      removed: { players: players.deletedCount, matches: matches.deletedCount, commands: commands.deletedCount },
    });
  }),
);

const loginSchema = z.object({
  serverKey: z.string().min(8).max(64),
  password: z.string().min(1).max(128),
});

/**
 * POST /api/servers/login: exchange a server key + admin password for a
 * version-stamped token scoped to that guild. PUBLIC (rate limited + lockout).
 */
serversRouter.post(
  '/login',
  loginLimiter,
  asyncHandler(async (req, res) => {
    const { serverKey, password } = loginSchema.parse(req.body);

    const lock = lockState(serverKey);
    if (lock.locked) {
      throw new ApiError(429, `Too many wrong passwords. Try again in ${Math.ceil(lock.retryMs / 60_000)} min.`);
    }

    const server = await Server.findOne({ serverKey }).exec();
    //Same error either way: don't reveal whether the key exists
    if (!server || !verifyPassword(password, server.adminPasswordHash)) {
      noteFailure(serverKey);
      throw new ApiError(401, 'Unknown server key or wrong password.');
    }

    failures.delete(serverKey);
    server.lastActiveAt = new Date();
    await server.save();
    res.json({
      token: signServerToken(server.guildId, server.tokenVersion),
      guildId: server.guildId,
      guildName: server.guildName,
    });
  }),
);

/**
 * GET /api/servers/lookup: resolve a server key to its name, so the website
 * can show which server a visitor is browsing. PUBLIC (rate limited).
 */
serversRouter.get(
  '/lookup',
  loginLimiter,
  asyncHandler(async (req: Request, res) => {
    const serverKey = String(req.query.key ?? '').trim();
    if (!serverKey) throw new ApiError(400, 'Provide ?key=<server key>.');
    const server = await Server.findOne({ serverKey }).lean().exec();
    if (!server) throw new ApiError(404, 'Unknown server key.');
    res.json({ guildId: server.guildId, guildName: server.guildName });
  }),
);

export default serversRouter;
