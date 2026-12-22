import { Router, type Request } from 'express';
import { z } from 'zod';
import { Player, type PlayerDoc } from '../models/Player';
import { Match } from '../models/Match';
import { lookupByRiotId } from '../services/riot/profile';
import { CHAMP_POOLS } from '../services/mmr';
import { RD_FLOOR, RD_CEILING } from '../services/glicko';
import { TIERS, DIVISIONS } from '../services/rank';
import { playerFromManualEntry, playerFromRiotProfile } from '../services/playerDrafts';
import { resetPlayer } from '../services/playerReset';
import { normalizeTags } from '../services/playerTags';
import { riotEnabled } from '../config/env';
import { ApiError, asyncHandler } from '../middleware/errors';
import { guildFilter, requireWriter } from '../middleware/auth';

export const playersRouter = Router();

const mmrField = z.number().int().min(0).max(6000);
const tagsField = z.array(z.string().max(24)).max(20);
const addedByField = z.string().max(32).optional();

const searchSchema = z.object({
  gameName: z.string().min(1),
  tagLine: z.string().min(1),
});

const manualSchema = z.object({
  source: z.literal('manual'),
  displayName: z.string().min(1).max(64),
  region: z.string().min(1).max(16).optional(),
  rank: z
    .object({
      tier: z.enum(TIERS),
      division: z.enum(DIVISIONS).optional(),
      leaguePoints: z.number().int().min(0).max(2000).optional(),
    })
    .optional(),
  mmr: mmrField.optional(),
  tags: tagsField.optional(),
  addedBy: addedByField,
});

const riotInjectSchema = searchSchema.extend({
  source: z.literal('riot'),
  tags: tagsField.optional(),
  addedBy: addedByField,
});

const injectSchema = z.discriminatedUnion('source', [manualSchema, riotInjectSchema]);

const updateTagsSchema = z.object({ tags: tagsField });

const mmrSchema = z
  .object({
    seedMMR: mmrField.optional(),
    mmr: mmrField.optional(),
    rd: z.number().int().min(RD_FLOOR).max(RD_CEILING).optional(),
  })
  .refine((d) => d.seedMMR !== undefined || d.mmr !== undefined || d.rd !== undefined, {
    message: 'Provide seedMMR, mmr and/or rd.',
  });

const rolesSchema = z.object({ champPool: z.enum(CHAMP_POOLS) });

const discordLinkSchema = z.object({
  discordUserId: z.string().min(1).max(32).nullable(),
});

async function loadScopedPlayer(req: Request): Promise<PlayerDoc> {
  const player = await Player.findById(req.params.id).exec();
  if (!player || (player.guildId ?? null) !== (req.guildId ?? null)) {
    throw new ApiError(404, 'Player not found.');
  }
  return player;
}

async function draftPlayer(body: z.infer<typeof injectSchema>, guildId: string | null) {
  if (body.source === 'manual') return playerFromManualEntry(body, guildId);
  if (!riotEnabled) {
    throw new ApiError(503, 'Riot injection is disabled. No Riot API key configured on the server.');
  }
  return playerFromRiotProfile(await lookupByRiotId(body.gameName, body.tagLine), guildId);
}

async function assertCanLink(req: Request, player: PlayerDoc, discordUserId: string): Promise<void> {
  const existing = await Player.findOne({ discordUserId, ...guildFilter(req) }).exec();
  if (existing && existing._id.toString() !== player._id.toString()) {
    throw new ApiError(409, 'That Discord account is already linked to another player.');
  }
  if (player.discordUserId && player.discordUserId !== discordUserId) {
    throw new ApiError(409, 'This player is already linked to a different Discord account. Unlink it first.');
  }
}

playersRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const players = await Player.find(guildFilter(req)).sort({ mmr: -1 }).exec();
    res.json({ players: players.map((p) => p.toPublic()) });
  }),
);

playersRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const player = await loadScopedPlayer(req);
    res.json({ player: player.toPublic() });
  }),
);

playersRouter.post(
  '/search',
  requireWriter,
  asyncHandler(async (req, res) => {
    if (!riotEnabled) {
      throw new ApiError(503, 'Player search is disabled. No Riot API key configured on the server.');
    }
    const { gameName, tagLine } = searchSchema.parse(req.body);
    const profile = await lookupByRiotId(gameName, tagLine);
    const { uniqueKey, displayName, region, seedMMR } = playerFromRiotProfile(profile, req.guildId ?? null);
    const existing = await Player.findOne({ uniqueKey }).exec();
    res.json({ profile, preview: { displayName, region, seedMMR }, alreadyInjected: Boolean(existing) });
  }),
);

playersRouter.post(
  '/',
  requireWriter,
  asyncHandler(async (req, res) => {
    const body = injectSchema.parse(req.body);
    const draft = await draftPlayer(body, req.guildId ?? null);

    const existing = await Player.findOne({ uniqueKey: draft.uniqueKey }).exec();
    if (existing) {
      throw new ApiError(409, 'This player has already been injected and cannot be reuploaded.');
    }

    const player = await Player.create({
      ...draft,
      tags: normalizeTags(body.tags),
      addedBy: body.addedBy ?? null,
    });
    res.status(201).json({ player: player.toPublic() });
  }),
);

playersRouter.patch(
  '/:id/tags',
  requireWriter,
  asyncHandler(async (req, res) => {
    const { tags } = updateTagsSchema.parse(req.body);
    const player = await loadScopedPlayer(req);
    player.tags = normalizeTags(tags);
    await player.save();
    res.json({ player: player.toPublic() });
  }),
);

playersRouter.patch(
  '/:id/mmr',
  requireWriter,
  asyncHandler(async (req, res) => {
    const body = mmrSchema.parse(req.body);
    const player = await loadScopedPlayer(req);
    if (body.seedMMR !== undefined) player.seedMMR = body.seedMMR;
    if (body.mmr !== undefined) player.mmr = body.mmr;
    if (body.rd !== undefined) player.rd = body.rd;
    await player.save();
    res.json({ player: player.toPublic() });
  }),
);

//The path says roles because the bot calls it by that name; it only sets the champion pool
playersRouter.patch(
  '/:id/roles',
  requireWriter,
  asyncHandler(async (req, res) => {
    const { champPool } = rolesSchema.parse(req.body);
    const player = await loadScopedPlayer(req);
    player.champPool = champPool;
    await player.save();
    res.json({ player: player.toPublic() });
  }),
);

playersRouter.patch(
  '/:id/discord',
  requireWriter,
  asyncHandler(async (req, res) => {
    const { discordUserId } = discordLinkSchema.parse(req.body);
    const player = await loadScopedPlayer(req);
    if (discordUserId) await assertCanLink(req, player, discordUserId);
    player.set('discordUserId', discordUserId ?? undefined);
    await player.save();
    res.json({ player: player.toPublic() });
  }),
);

//One player per request: resetting a whole roster at once would outlast the gateway timeout
playersRouter.post(
  '/:id/reset',
  requireWriter,
  asyncHandler(async (req, res) => {
    const player = await loadScopedPlayer(req);
    res.json(await resetPlayer(player));
  }),
);

playersRouter.delete(
  '/:id',
  requireWriter,
  asyncHandler(async (req, res) => {
    const player = await loadScopedPlayer(req);

    const openMatch = await Match.findOne({
      guildId: player.guildId ?? null,
      status: { $in: ['pending', 'inProgress'] },
      $or: [{ 'teamA.player': player._id }, { 'teamB.player': player._id }],
    })
      .select('name')
      .lean()
      .exec();
    if (openMatch) {
      throw new ApiError(
        409,
        `${player.displayName} is in an open match (${openMatch.name ?? 'unnamed'}). Delete or confirm that match first.`,
      );
    }

    await player.deleteOne();
    res.json({ ok: true });
  }),
);

export default playersRouter;
