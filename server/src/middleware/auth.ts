import { timingSafeEqual } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { env, writesProtected } from '../config/env';
import { verifyServerToken } from '../services/passwords';
import { Server } from '../models/Server';
import { ApiError, asyncHandler } from './errors';

export type Actor = 'admin' | 'bot';
//'public' is a visitor with no token
export type CreatorActor = Actor | 'public';

export interface Identity {
  actor: Actor;
  //Set only by a server's own admin token; null reaches every server
  guildId: string | null;
  //Set only with guildId
  tokenVersion?: number;
}

declare global {
  namespace Express {
    interface Request {
      actor?: Actor;
      //null only in unscoped local dev
      guildId?: string | null;
      //undefined: not checked yet; null: no valid token
      auth?: Identity | null;
    }
  }
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

function extractToken(req: Request): string | null {
  const header = req.header('authorization');
  if (header?.toLowerCase().startsWith('bearer ')) {
    return header.slice(7).trim();
  }
  const x = req.header('x-auth-token');
  return x ? x.trim() : null;
}

//Leaves a server token's version unchecked, because that needs the database
function identifyToken(req: Request): Identity | null {
  const token = extractToken(req);
  if (!token) return null;
  if (env.ADMIN_TOKEN.trim() && safeEqual(token, env.ADMIN_TOKEN)) return { actor: 'admin', guildId: null };
  if (env.BOT_TOKEN.trim() && safeEqual(token, env.BOT_TOKEN)) return { actor: 'bot', guildId: null };
  const claims = verifyServerToken(token);
  if (claims) return { actor: 'admin', guildId: claims.guildId, tokenVersion: claims.version };
  return null;
}

export async function authenticate(req: Request): Promise<Identity | null> {
  if (req.auth !== undefined) return req.auth;
  let id = identifyToken(req);
  if (id?.guildId) {
    //A new password raises the version, so older logins stop working
    const server = await Server.findOne({ guildId: id.guildId }).select('tokenVersion').lean().exec();
    if (!server || (server.tokenVersion ?? 0) !== (id.tokenVersion ?? 0)) id = null;
  }
  req.auth = id;
  return id;
}

//Relies on resolveScope having filled in req.auth
export function resolveCreator(req: Request): CreatorActor {
  if (!writesProtected) return 'admin';
  return (req.auth ?? null)?.actor ?? 'public';
}

export const requireWriter = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  if (!writesProtected) {
    req.actor = 'admin';
    next();
    return;
  }
  const id = await authenticate(req);
  if (!id) {
    next(new ApiError(401, 'Unauthorized: admin or bot token required for this action.'));
    return;
  }
  req.actor = id.actor;
  next();
});

export function writerOf(req: Request): Actor {
  if (!req.actor) throw new Error('writerOf only works on routes behind requireWriter.');
  return req.actor;
}

export function isGlobalActor(req: Request): boolean {
  if (!writesProtected) return true;
  const id = req.auth ?? null;
  return id !== null && id.guildId === null;
}

//An unknown server key gets a scope that matches no data, instead of an error
export const resolveScope = asyncHandler(async (req, _res, next) => {
  const id = await authenticate(req);

  if (id?.guildId) {
    req.guildId = id.guildId;
    bumpActivity(req);
    next();
    return;
  }

  const guildHeader = req.header('x-guild-id')?.trim();
  if (guildHeader && (id?.actor === 'bot' || id?.actor === 'admin' || !writesProtected)) {
    req.guildId = guildHeader;
    bumpActivity(req);
    next();
    return;
  }

  const serverKey = req.header('x-server-key')?.trim();
  if (serverKey) {
    const server = await Server.findOne({ serverKey }).lean().exec();
    req.guildId = server ? server.guildId : 'unknown-server-key';
    bumpActivity(req);
    next();
    return;
  }

  //Matches only data without a server, which exists in local dev
  req.guildId = null;
  next();
});

//Reading does not count, or the bot's own polling would keep abandoned servers alive
function bumpActivity(req: Request): void {
  if (req.method === 'GET') return;
  const guildId = req.guildId;
  if (!guildId || guildId === 'unknown-server-key') return;
  void Server.updateOne({ guildId }, { $set: { lastActiveAt: new Date() } }).exec().catch(() => undefined);
}

export function guildFilter(req: Request): { guildId: string | null } {
  return { guildId: req.guildId ?? null };
}
