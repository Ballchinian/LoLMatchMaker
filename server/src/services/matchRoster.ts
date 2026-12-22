import { Player, type PlayerDoc } from '../models/Player';
import { Match, type MatchDoc, type RosterEntry } from '../models/Match';
import { ApiError } from '../middleware/errors';
import { entryFor } from './lookup';

export async function loadPlayers(
  teamA: string[],
  teamB: string[],
  guildId: string | null,
): Promise<Map<string, PlayerDoc>> {
  const overlap = teamA.filter((id) => teamB.includes(id));
  if (overlap.length > 0) throw new ApiError(400, 'A player cannot be on both teams.');

  const allIds = [...teamA, ...teamB];
  if (new Set(allIds).size !== allIds.length) throw new ApiError(400, 'Duplicate player ids.');

  const players = await Player.find({ _id: { $in: allIds }, guildId }).exec();
  if (players.length !== allIds.length) throw new ApiError(404, 'One or more players were not found.');

  return new Map(players.map((p) => [p._id.toString(), p]));
}

export function rosterFrom(ids: string[], byId: Map<string, PlayerDoc>): RosterEntry[] {
  return ids.map((id) => {
    const p = entryFor(byId, id);
    return { player: p._id, displayName: p.displayName, mmrAtCreate: p.mmr };
  });
}

export function rosterIds(entries: RosterEntry[]): string[] {
  return entries.map((e) => e.player.toString());
}

export async function assertPlayersFree(match: MatchDoc): Promise<void> {
  const roster = [...match.teamA, ...match.teamB];
  const ids = roster.map((e) => e.player);
  const clash = await Match.findOne({
    guildId: match.guildId ?? null,
    status: 'inProgress',
    _id: { $ne: match._id },
    $or: [{ 'teamA.player': { $in: ids } }, { 'teamB.player': { $in: ids } }],
  })
    .lean()
    .exec();
  if (!clash) return;

  const inClash = new Set(rosterIds([...clash.teamA, ...clash.teamB]));
  const busy = roster.filter((e) => inClash.has(e.player.toString())).map((e) => e.displayName);
  throw new ApiError(
    409,
    `Already playing in ${clash.name ?? 'another match'}: ${busy.join(', ')}. A player can only be in one active game.`,
  );
}
