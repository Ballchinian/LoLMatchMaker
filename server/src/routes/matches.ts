import { Router, type Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { Player } from '../models/Player';
import { Match, type MatchDoc, type RosterEntry } from '../models/Match';
import { findRecentCustomResult } from '../services/riot/customResult';
import { riotEnabled, writesProtected } from '../config/env';
import { uniqueLobbyName } from '../services/lobbyName';
import { assertPlayersFree, loadPlayers, rosterFrom, rosterIds } from '../services/matchRoster';
import { confirmMatch, reverseMatch } from '../services/matchResults';
import { newProposalToken, ownsProposal, resolveProposer } from '../services/proposals';
import { enqueueCleanup, enqueueRoleSync } from '../services/botQueue';
import { ApiError, asyncHandler } from '../middleware/errors';
import { guildFilter, requireWriter, resolveCreator, writerOf, type Actor } from '../middleware/auth';

export const matchesRouter = Router();

const createLimiter = rateLimit({ windowMs: 60_000, max: 30, standardHeaders: true, legacyHeaders: false });

const teamsSchema = z.object({
  teamA: z.array(z.string()).min(1).max(10),
  teamB: z.array(z.string()).min(1).max(10),
  winner: z.enum(['A', 'B']).optional(),
  proposedWinner: z.enum(['A', 'B']).optional(),
  reportedBy: z.string().max(40).optional(),
  proposedByPlayerId: z.string().optional(),
});

const confirmSchema = z.object({
  winner: z.enum(['A', 'B']).optional(),
});

async function loadScopedMatch(req: Request, opts?: { withToken?: boolean }): Promise<MatchDoc> {
  let query = Match.findById(req.params.id);
  if (opts?.withToken) query = query.select('+proposalToken');
  const match = await query.exec();
  if (!match || (match.guildId ?? null) !== (req.guildId ?? null)) {
    throw new ApiError(404, 'Match not found.');
  }
  return match;
}

function assertDeletable(match: MatchDoc, isPrivileged: boolean, token: string): void {
  if (isPrivileged) {
    if (match.status !== 'pending' && match.status !== 'inProgress') {
      throw new ApiError(409, 'Confirmed matches can\'t be deleted. Reverse them instead.');
    }
    return;
  }
  if (match.status !== 'pending') {
    throw new ApiError(409, 'Only pending proposals can be deleted.');
  }
  if (!ownsProposal(token, match.proposalToken ?? '')) {
    throw new ApiError(401, 'Only the player who proposed this match (or an admin) can delete it.');
  }
}

matchesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const matches = await Match.find(guildFilter(req)).sort({ createdAt: -1 }).limit(100).lean().exec();
    res.json({ matches });
  }),
);

matchesRouter.get(
  '/:id/detected-winner',
  requireWriter,
  asyncHandler(async (req, res) => {
    const match = await loadScopedMatch(req);
    if (match.status !== 'pending' && match.status !== 'inProgress') {
      throw new ApiError(409, 'Only pending or in-progress matches have a winner to detect.');
    }

    const allIds = rosterIds([...match.teamA, ...match.teamB]);
    const players = await Player.find({ _id: { $in: allIds } }).exec();
    const byId = new Map(players.map((p) => [p._id.toString(), p]));
    const puuidsOf = (entries: RosterEntry[]) =>
      entries
        .map((e) => byId.get(e.player.toString())?.riot?.puuid)
        .filter((x): x is string => Boolean(x));

    const createdAt = (match as unknown as { createdAt: Date }).createdAt;
    const detected = riotEnabled
      ? await findRecentCustomResult(puuidsOf(match.teamA), puuidsOf(match.teamB), createdAt.getTime()).catch(
          () => null,
        )
      : null;
    res.json({ detected });
  }),
);

matchesRouter.post(
  '/',
  createLimiter,
  asyncHandler(async (req, res) => {
    const body = teamsSchema.parse(req.body);
    const creator = resolveCreator(req);
    const isPrivileged = creator !== 'public';
    const guildId = req.guildId ?? null;
    const byId = await loadPlayers(body.teamA, body.teamB, guildId);

    const proposer = isPrivileged ? null : await resolveProposer(body.proposedByPlayerId, byId, guildId);
    const proposalToken = isPrivileged ? undefined : newProposalToken();

    const match = await Match.create({
      status: 'pending',
      guildId,
      name: await uniqueLobbyName(guildId),
      teamA: rosterFrom(body.teamA, byId),
      teamB: rosterFrom(body.teamB, byId),
      winner: null,
      proposedWinner: body.proposedWinner ?? null,
      reportedBy: body.reportedBy?.trim() || proposer?.displayName || undefined,
      proposedByPlayer: proposer?._id ?? null,
      proposedByDiscordId: proposer?.discordUserId ?? null,
      proposalToken,
      createdByActor: creator,
    });

    if (isPrivileged && body.winner) {
      const players = await confirmMatch(match, body.winner, creator as Actor);
      await enqueueRoleSync(match, creator as Actor);
      res.status(201).json({ match, players });
      return;
    }

    //A created document still holds the token: the schema only hides it from queries
    const json = match.toObject() as unknown as Record<string, unknown>;
    delete json.proposalToken;
    res.status(201).json({ match: json, players: [], proposalToken });
  }),
);

matchesRouter.post(
  '/:id/confirm',
  requireWriter,
  asyncHandler(async (req, res) => {
    const { winner } = confirmSchema.parse(req.body);
    const match = await loadScopedMatch(req);
    if (match.status !== 'pending' && match.status !== 'inProgress') {
      throw new ApiError(409, 'This match has already been confirmed.');
    }

    const effectiveWinner = winner ?? match.proposedWinner ?? null;
    if (effectiveWinner !== 'A' && effectiveWinner !== 'B') {
      throw new ApiError(400, 'Specify the winner (A or B). No proposed winner to fall back on.');
    }

    const wasInProgress = match.status === 'inProgress';
    const players = await confirmMatch(match, effectiveWinner, writerOf(req));
    if (wasInProgress) await enqueueCleanup(match, req.actor);
    await enqueueRoleSync(match, req.actor);
    res.json({ match, players });
  }),
);

matchesRouter.post(
  '/:id/start',
  requireWriter,
  asyncHandler(async (req, res) => {
    const match = await loadScopedMatch(req);
    if (match.status !== 'pending') {
      throw new ApiError(409, 'Only pending matches can be started.');
    }
    await assertPlayersFree(match);
    match.status = 'inProgress';
    match.startedAt = new Date();
    await match.save();
    res.json({ match });
  }),
);

matchesRouter.post(
  '/:id/stop',
  requireWriter,
  asyncHandler(async (req, res) => {
    const match = await loadScopedMatch(req);
    if (match.status !== 'inProgress') {
      throw new ApiError(409, 'Only in-progress matches can be cancelled.');
    }
    match.status = 'pending';
    match.startedAt = null;
    await match.save();
    await enqueueCleanup(match, req.actor);
    res.json({ match });
  }),
);

matchesRouter.post(
  '/:id/reverse',
  requireWriter,
  asyncHandler(async (req, res) => {
    const match = await loadScopedMatch(req);
    if (match.status !== 'confirmed') {
      throw new ApiError(409, 'Only confirmed matches can be reversed.');
    }
    const players = await reverseMatch(match, writerOf(req));
    await enqueueRoleSync(match, req.actor);
    res.json({ match, players });
  }),
);

matchesRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const match = await loadScopedMatch(req, { withToken: true });
    const isPrivileged = !writesProtected || (req.auth ?? null) !== null;
    assertDeletable(match, isPrivileged, req.header('x-proposal-token')?.trim() ?? '');

    const wasInProgress = match.status === 'inProgress';
    await match.deleteOne();
    if (wasInProgress) await enqueueCleanup(match, req.actor);
    res.json({ ok: true });
  }),
);

export default matchesRouter;
