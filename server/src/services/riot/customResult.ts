import { assertEnabled } from './client';
import { fetchGameIds, fetchReadableGames, type Game } from './games';

type Side = 'A' | 'B';

export interface DetectedCustomResult {
  winner: Side;
  gameId: string;
  gameEndedAt: number; //epoch ms
}

const MIN_KNOWN_PLAYERS = 4;
const MIN_LOBBY_SHARE = 0.8;
const MIN_GAME_SECONDS = 300;
const MAX_GAMES_CHECKED = 8;

async function recentGameIds(teamA: string[], teamB: string[], sinceMs: number): Promise<string[]> {
  //Riot can leave a custom game out of one player's history and still list it in another's
  const sampled = [teamA[0], teamB[0], teamA[1] ?? teamB[1]].filter((p) => p !== undefined);
  const ids = new Set<string>();
  for (const puuid of sampled) {
    const found = await fetchGameIds(puuid, { startTime: Math.floor(sinceMs / 1000), count: 5 }).catch(() => []);
    for (const id of found) ids.add(id);
  }
  return [...ids];
}

function isFinishedCustom(game: Game): boolean {
  const isCustom = game.queueId === 0 || game.gameType === 'CUSTOM_GAME';
  return isCustom && game.gameDuration >= MIN_GAME_SECONDS;
}

function winningSide(game: Game, teamA: string[], teamB: string[]): Side | null {
  const wonGame = new Map(game.participants.map((p) => [p.puuid, p.win]));
  const known = [...teamA, ...teamB];
  const present = known.filter((p) => wonGame.has(p)).length;
  if (present < Math.max(MIN_KNOWN_PLAYERS, Math.ceil(known.length * MIN_LOBBY_SHARE))) return null;

  const agreeAWon =
    teamA.filter((p) => wonGame.get(p) === true).length + teamB.filter((p) => wonGame.get(p) === false).length;
  //One player may have sat on the other side from the website's teams
  if (agreeAWon >= present - 1) return 'A';
  if (agreeAWon <= 1) return 'B';
  return null;
}

//Riot only guarantees tournament-code games in its history, so null means unknown, not that no game was played
export async function findRecentCustomResult(
  teamA: string[],
  teamB: string[],
  sinceMs: number,
): Promise<DetectedCustomResult | null> {
  assertEnabled();
  if (teamA.length + teamB.length < MIN_KNOWN_PLAYERS) return null;

  const ids = await recentGameIds(teamA, teamB, sinceMs);
  const games = await fetchReadableGames(ids.slice(0, MAX_GAMES_CHECKED));

  let latest: DetectedCustomResult | null = null;
  for (const { id, info } of games) {
    const winner = isFinishedCustom(info) ? winningSide(info, teamA, teamB) : null;
    if (!winner) continue;
    const gameEndedAt = info.gameEndTimestamp ?? info.gameCreation + info.gameDuration * 1000;
    if (!latest || gameEndedAt > latest.gameEndedAt) latest = { winner, gameId: id, gameEndedAt };
  }
  return latest;
}
