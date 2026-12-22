import { Player, type PublicPlayer } from '../models/Player';
import type { MatchDoc, RosterEntry } from '../models/Match';
import type { Actor } from '../middleware/auth';
import { applyMatchResult, type GlickoPlayer, type GlickoResult } from './glicko';
import { entryFor } from './lookup';
import { loadPlayers, rosterIds } from './matchRoster';

function recordChanges(entries: RosterEntry[], changes: GlickoResult[]): void {
  const changeById = new Map(changes.map((c) => [c.id, c]));
  for (const e of entries) {
    const c = entryFor(changeById, e.player.toString());
    e.before = c.before;
    e.after = c.after;
    e.delta = c.delta;
    e.rdBefore = c.rdBefore;
    e.rdAfter = c.rdAfter;
  }
}

async function updateLadder(changes: GlickoResult[], winnerIds: string[], playedAt: Date): Promise<void> {
  await Promise.all(
    changes.map((c) => {
      const won = winnerIds.includes(c.id);
      return Player.updateOne(
        { _id: c.id },
        {
          $set: { mmr: c.after, rd: c.rdAfter, lastMatchAt: playedAt },
          $inc: { gamesPlayed: 1, wins: won ? 1 : 0, losses: won ? 0 : 1 },
        },
      ).exec();
    }),
  );
}

export async function confirmMatch(match: MatchDoc, winner: 'A' | 'B', actor: Actor): Promise<PublicPlayer[]> {
  const teamAIds = rosterIds(match.teamA);
  const teamBIds = rosterIds(match.teamB);
  const now = new Date();

  const byId = await loadPlayers(teamAIds, teamBIds, match.guildId ?? null);
  const toGlicko = (ids: string[]): GlickoPlayer[] =>
    ids.map((id) => {
      const p = entryFor(byId, id);
      return { id, mmr: p.mmr, rd: p.liveRD(now) };
    });
  const outcome = applyMatchResult(toGlicko(teamAIds), toGlicko(teamBIds), winner);

  recordChanges([...match.teamA, ...match.teamB], outcome.changes);
  match.status = 'confirmed';
  match.winner = winner;
  match.teamAAvg = Math.round(outcome.teamAAvg);
  match.teamBAvg = Math.round(outcome.teamBAvg);
  match.expectedA = Math.round(outcome.expectedA * 1000) / 1000;
  match.confirmedByActor = actor;
  match.confirmedAt = now;
  //Saving first claims the match: a second request holding an older copy fails here, before ratings move
  await match.save();
  await updateLadder(outcome.changes, winner === 'A' ? teamAIds : teamBIds, now);

  const updated = await Player.find({ _id: { $in: [...teamAIds, ...teamBIds] } }).exec();
  return updated.map((p) => p.toPublic());
}

export async function reverseMatch(match: MatchDoc, actor: Actor): Promise<PublicPlayer[]> {
  const allIds = rosterIds([...match.teamA, ...match.teamB]);
  const players = await Player.find({ _id: { $in: allIds } }).exec();
  const byId = new Map(players.map((p) => [p._id.toString(), p]));

  const undo = (entries: RosterEntry[], won: boolean) => {
    for (const e of entries) {
      const p = byId.get(e.player.toString());
      if (!p) continue;
      p.mmr = Math.max(0, p.mmr - (e.delta ?? 0));
      if (e.rdBefore != null) p.rd = e.rdBefore;
      p.gamesPlayed = Math.max(0, p.gamesPlayed - 1);
      if (won) p.wins = Math.max(0, p.wins - 1);
      else p.losses = Math.max(0, p.losses - 1);
    }
  };
  undo(match.teamA, match.winner === 'A');
  undo(match.teamB, match.winner === 'B');

  match.status = 'reversed';
  match.reversedByActor = actor;
  match.reversedAt = new Date();
  await match.save();
  await Promise.all(players.map((p) => p.save()));

  return players.map((p) => p.toPublic());
}
