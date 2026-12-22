import { riotGet } from './client';

export interface GameParticipant {
  puuid: string;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  championName?: string;
}

export interface Game {
  queueId: number;
  gameType: string;
  gameDuration: number; //seconds
  gameCreation: number; //epoch ms
  gameEndTimestamp?: number; //epoch ms
  participants: GameParticipant[];
}

export function fetchGameIds(puuid: string, params: Record<string, string | number>): Promise<string[]> {
  return riotGet<string[]>('region', `/lol/match/v5/matches/by-puuid/${encodeURIComponent(puuid)}/ids`, params);
}

export async function fetchReadableGames(ids: string[]): Promise<{ id: string; info: Game }[]> {
  const games = await Promise.all(
    ids.map((id) =>
      riotGet<{ info: Game }>('region', `/lol/match/v5/matches/${encodeURIComponent(id)}`)
        .then(({ info }) => ({ id, info }))
        .catch(() => null),
    ),
  );
  return games.filter((game) => game !== null);
}
