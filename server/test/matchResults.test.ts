import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Match, type MatchDoc } from '../src/models/Match';
import { Player } from '../src/models/Player';
import { confirmMatch, reverseMatch } from '../src/services/matchResults';
import { useInMemoryCollection } from './support/inMemoryCollection';

useInMemoryCollection(Player);
useInMemoryCollection(Match);

const START = { mmr: 1500, wins: 3, losses: 2, gamesPlayed: 5 };
let created = 0;

async function newPlayer() {
  created += 1;
  return Player.create({
    ...START,
    source: 'manual',
    guildId: 'guild',
    uniqueKey: `player-${created}`,
    displayName: `Player ${created}`,
    region: 'manual',
    seedMMR: START.mmr,
    rd: 200,
  });
}

async function newMatch() {
  const a = await newPlayer();
  const b = await newPlayer();
  const entry = (p: typeof a) => ({ player: p._id, displayName: p.displayName, mmrAtCreate: p.mmr });
  const match = await Match.create({
    status: 'inProgress',
    guildId: 'guild',
    teamA: [entry(a)],
    teamB: [entry(b)],
    createdByActor: 'admin',
  });
  const load = async () => (await Match.findById(match._id).exec()) as MatchDoc;
  return { a, b, load };
}

async function standing(id: unknown) {
  const player = await Player.findById(id).exec();
  assert.ok(player);
  const { mmr, wins, losses, gamesPlayed } = player;
  return { mmr, wins, losses, gamesPlayed };
}

test('a match two people confirm at once is rated once, for the first winner', async () => {
  const { a, b, load } = await newMatch();
  const first = await load();
  const second = await load();

  await confirmMatch(first, 'A', 'admin');
  const ratedA = await standing(a._id);
  const ratedB = await standing(b._id);
  assert.ok(ratedA.mmr > START.mmr && ratedB.mmr < START.mmr);
  assert.deepEqual([ratedA.wins, ratedA.gamesPlayed], [4, 6]);

  await assert.rejects(confirmMatch(second, 'B', 'bot'));
  assert.deepEqual(await standing(a._id), ratedA);
  assert.deepEqual(await standing(b._id), ratedB);
  assert.equal((await load()).winner, 'A');
});

test('a result two people reverse at once is undone once', async () => {
  const { a, b, load } = await newMatch();
  await confirmMatch(await load(), 'A', 'admin');
  const first = await load();
  const second = await load();

  await reverseMatch(first, 'admin');
  await assert.rejects(reverseMatch(second, 'admin'));

  assert.deepEqual(await standing(a._id), START);
  assert.deepEqual(await standing(b._id), START);
});

test('cancelling a game that was just confirmed does not reopen it', async () => {
  const { load } = await newMatch();
  const confirming = await load();
  const cancelling = await load();

  await confirmMatch(confirming, 'A', 'admin');
  cancelling.status = 'pending';
  await assert.rejects(cancelling.save());

  assert.equal((await load()).status, 'confirmed');
});
