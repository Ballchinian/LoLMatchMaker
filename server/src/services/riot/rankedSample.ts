import { env } from '../../config/env';
import { classifyChampPool, type ChampPool, type RecentForm } from '../mmr';
import { fetchGameIds, fetchReadableGames, type GameParticipant } from './games';

export interface RankedSample {
  recent: RecentForm | null;
  champPool: ChampPool | null;
}

export const NO_SAMPLE: RankedSample = { recent: null, champPool: null };

function summarize(played: GameParticipant[]): RankedSample {
  const games = played.length;
  if (games === 0) return NO_SAMPLE;

  const champCounts = new Map<string, number>();
  for (const { championName } of played) {
    if (championName) champCounts.set(championName, (champCounts.get(championName) ?? 0) + 1);
  }
  const wins = played.filter((p) => p.win).length;
  const kdaSum = played.reduce((sum, p) => sum + (p.kills + p.assists) / Math.max(1, p.deaths), 0);
  return {
    recent: { games, winRate: wins / games, avgKDA: kdaSum / games },
    champPool: classifyChampPool(champCounts, games),
  };
}

export async function fetchRankedSample(puuid: string): Promise<RankedSample> {
  const count = env.RIOT_RECENT_MATCH_COUNT;
  if (count <= 0) return NO_SAMPLE;
  try {
    const games = await fetchReadableGames(await fetchGameIds(puuid, { count, type: 'ranked' }));
    return summarize(games.flatMap(({ info }) => info.participants.find((p) => p.puuid === puuid) ?? []));
  } catch {
    //A player can still be added without their recent games
    return NO_SAMPLE;
  }
}
