import type { RiotProfile } from './riot/profile';
import type { RankInput } from './rank';
import { computeSeedMMR } from './mmr';
import { seedRD } from './glicko';

function scopedKey(guildId: string | null, key: string): string {
  return guildId ? `${guildId}:${key}` : key;
}

function manualUniqueKey(region: string, displayName: string): string {
  const name = displayName.trim().toLowerCase().replace(/\s+/g, ' ');
  return `manual:${region.toLowerCase()}:${name}`;
}

export function playerFromRiotProfile(profile: RiotProfile, guildId: string | null) {
  const { rank } = profile;
  const seedMMR = computeSeedMMR({ riotRank: rank, seasonWins: rank?.wins, seasonLosses: rank?.losses });

  return {
    source: 'riot' as const,
    guildId,
    uniqueKey: scopedKey(guildId, `riot:${profile.puuid}`),
    displayName: `${profile.gameName}#${profile.tagLine}`,
    region: profile.platform,
    riot: {
      puuid: profile.puuid,
      gameName: profile.gameName,
      tagLine: profile.tagLine,
      platform: profile.platform,
      region: profile.region,
      summonerLevel: profile.summonerLevel,
      profileIconId: profile.profileIconId,
      queueType: rank?.queueType,
      tier: rank?.tier,
      division: rank?.division,
      leaguePoints: rank?.leaguePoints,
      wins: rank?.wins,
      losses: rank?.losses,
    },
    recent: profile.recent ?? undefined,
    seedMMR,
    mmr: seedMMR,
    rd: seedRD(rank ? rank.wins + rank.losses : null),
    champPool: profile.detectedChampPool ?? 'diverse',
  };
}

interface ManualEntry {
  displayName: string;
  region?: string;
  rank?: RankInput;
  mmr?: number;
}

export function playerFromManualEntry(entry: ManualEntry, guildId: string | null) {
  const region = entry.region?.trim() || 'manual';
  const seedMMR = computeSeedMMR({ manualMMR: entry.mmr, riotRank: entry.rank });

  return {
    source: 'manual' as const,
    guildId,
    uniqueKey: scopedKey(guildId, manualUniqueKey(region, entry.displayName)),
    displayName: entry.displayName.trim(),
    region,
    seedMMR,
    mmr: seedMMR,
    rd: seedRD(null),
  };
}
