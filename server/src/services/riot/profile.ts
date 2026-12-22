import { env } from '../../config/env';
import type { ChampPool, RecentForm } from '../mmr';
import type { Division, Tier } from '../rank';
import { RiotError, assertEnabled, riotGet, toRiotError } from './client';
import { NO_SAMPLE, fetchRankedSample } from './rankedSample';

interface RiotRankEntry {
  queueType: string;
  tier: Tier;
  division: Division;
  leaguePoints: number;
  wins: number;
  losses: number;
}

type LeagueEntry = Omit<RiotRankEntry, 'division'> & { rank: Division };

interface RiotAccount {
  puuid: string;
  gameName: string;
  tagLine: string;
}

interface SummonerCosmetics {
  summonerLevel?: number;
  profileIconId?: number;
}

export interface RiotProfile extends RiotAccount, SummonerCosmetics {
  platform: string;
  region: string;
  rank: RiotRankEntry | null;
  recent: RecentForm | null;
  detectedChampPool: ChampPool | null;
}

async function fetchAccount(name: string, tag: string): Promise<RiotAccount> {
  try {
    const { puuid, gameName, tagLine } = await riotGet<RiotAccount>(
      'region',
      `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(name)}/${encodeURIComponent(tag)}`,
    );
    return { puuid, gameName: gameName ?? name, tagLine: tagLine ?? tag };
  } catch (err) {
    throw toRiotError(err, `Riot ID "${name}#${tag}"`);
  }
}

async function fetchCosmetics(puuid: string): Promise<SummonerCosmetics> {
  try {
    const { summonerLevel, profileIconId } = await riotGet<SummonerCosmetics>(
      'platform',
      `/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(puuid)}`,
    );
    return { summonerLevel, profileIconId };
  } catch {
    return {};
  }
}

async function fetchRank(puuid: string): Promise<RiotRankEntry | null> {
  try {
    const entries = await riotGet<LeagueEntry[]>(
      'platform',
      `/lol/league/v4/entries/by-puuid/${encodeURIComponent(puuid)}`,
    );
    const entry =
      entries.find((e) => e.queueType === 'RANKED_SOLO_5x5') ??
      entries.find((e) => e.queueType === 'RANKED_FLEX_SR') ??
      entries[0];
    if (!entry) return null;
    const { queueType, tier, rank, leaguePoints, wins, losses } = entry;
    return { queueType, tier, division: rank, leaguePoints, wins, losses };
  } catch (err) {
    throw toRiotError(err, 'Ranked data');
  }
}

export async function lookupByRiotId(
  gameName: string,
  tagLine: string,
  { includeRecent = true }: { includeRecent?: boolean } = {},
): Promise<RiotProfile> {
  assertEnabled();
  const name = gameName.trim();
  const tag = tagLine.trim().replace(/^#/, '');
  if (!name || !tag) {
    throw new RiotError('Provide a Riot ID as gameName#tagLine.', 400);
  }

  const account = await fetchAccount(name, tag);
  const cosmetics = await fetchCosmetics(account.puuid);
  const rank = await fetchRank(account.puuid);
  const { recent, champPool } = includeRecent ? await fetchRankedSample(account.puuid) : NO_SAMPLE;
  return {
    ...account,
    platform: env.RIOT_PLATFORM,
    region: env.RIOT_REGION,
    ...cosmetics,
    rank,
    recent,
    detectedChampPool: champPool,
  };
}
