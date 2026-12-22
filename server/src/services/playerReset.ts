import { Player, type PlayerDoc } from '../models/Player';
import { riotEnabled } from '../config/env';
import { ApiError } from '../middleware/errors';
import { seedRD } from './glicko';
import { playerFromRiotProfile } from './playerDrafts';
import { lookupByRiotId } from './riot/profile';

interface ResetView {
  displayName: string;
  mmr: number;
  seedMMR: number;
  rd: number;
  wins: number;
  losses: number;
  gamesPlayed: number;
  //Such as "GOLD II 40LP"; null without a rank
  riotRank: string | null;
}

const EMPTY_RECORD = { wins: 0, losses: 0, gamesPlayed: 0, lastMatchAt: null };

function resetView(p: PlayerDoc): ResetView {
  const riot = p.riot;
  return {
    displayName: p.displayName,
    mmr: p.mmr,
    seedMMR: p.seedMMR,
    rd: p.liveRD(),
    wins: p.wins,
    losses: p.losses,
    gamesPlayed: p.gamesPlayed,
    riotRank: riot?.tier ? `${riot.tier}${riot.division ? ` ${riot.division}` : ''} ${riot.leaguePoints ?? 0}LP` : null,
  };
}

async function freshRiotRating(gameName: string, tagLine: string, guildId: string | null) {
  //The recent match sample is up to 31 Riot calls, enough to hit the gateway timeout
  const profile = await lookupByRiotId(gameName, tagLine, { includeRecent: false });
  const draft = playerFromRiotProfile(profile, guildId);
  return {
    displayName: draft.displayName,
    riot: draft.riot,
    recent: draft.recent ?? null,
    seedMMR: draft.seedMMR,
    mmr: draft.seedMMR,
    rd: draft.rd,
  };
}

function storedSeedRating(player: PlayerDoc) {
  const riot = player.riot;
  return {
    mmr: player.seedMMR,
    rd: seedRD(riot?.tier ? (riot.wins ?? 0) + (riot.losses ?? 0) : null),
  };
}

export async function resetPlayer(player: PlayerDoc) {
  const before = resetView(player);
  const { gameName, tagLine } = player.riot ?? {};
  const riotId = player.source === 'riot' && riotEnabled && gameName && tagLine ? { gameName, tagLine } : null;
  const rating = riotId
    ? await freshRiotRating(riotId.gameName, riotId.tagLine, player.guildId ?? null)
    : storedSeedRating(player);

  await Player.updateOne(
    { _id: player._id },
    { $set: { ...rating, ...EMPTY_RECORD } },
    { overwriteImmutable: true },
  ).exec();
  const fresh = await Player.findById(player._id).exec();
  if (!fresh) throw new ApiError(404, 'Player vanished during reset.');
  return { player: fresh.toPublic(), before, after: resetView(fresh), refreshedFromRiot: riotId !== null };
}
