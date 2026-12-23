import { ADMIN, BOT } from './support/testTokens';
import assert from 'node:assert/strict';
import type { Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import express from 'express';
import { resolveScope } from '../src/middleware/auth';
import { BotCommand } from '../src/models/BotCommand';
import { Match } from '../src/models/Match';
import { Player } from '../src/models/Player';
import { Server } from '../src/models/Server';
import matchesRouter from '../src/routes/matches';
import { useInMemoryCollection } from './support/inMemoryCollection';

useInMemoryCollection(Player);
useInMemoryCollection(Match);
useInMemoryCollection(BotCommand);
useInMemoryCollection(Server);

let http: HttpServer;
let created = 0;

before(async () => {
  const app = express().use(express.json()).use('/matches', resolveScope, matchesRouter);
  await new Promise<void>((ready) => {
    http = app.listen(0, '127.0.0.1', () => ready());
  });
});
after(() => http.close());

async function post(token: string, path: string, body: object = {}) {
  const { port } = http.address() as AddressInfo;
  const res = await fetch(`http://127.0.0.1:${port}/matches${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'X-Guild-Id': 'guild' },
    body: JSON.stringify(body),
  });
  assert.ok(res.ok, `${path} answered ${res.status}`);
  return (await res.json()) as { match: { _id: string } };
}

async function newPlayer() {
  created += 1;
  return Player.create({
    source: 'manual',
    guildId: 'guild',
    uniqueKey: `player-${created}`,
    displayName: `Player ${created}`,
    region: 'manual',
    seedMMR: 1500,
    mmr: 1500,
    rd: 200,
  });
}

async function newMatch(status: 'pending' | 'inProgress') {
  const entry = (p: Awaited<ReturnType<typeof newPlayer>>) => ({
    player: p._id,
    displayName: p.displayName,
    mmrAtCreate: p.mmr,
  });
  const match = await Match.create({
    status,
    guildId: 'guild',
    teamA: [entry(await newPlayer())],
    teamB: [entry(await newPlayer())],
    createdByActor: 'admin',
  });
  return match._id.toString();
}

async function queuedFor(matchId: string) {
  const commands = await BotCommand.find({ match: matchId }).exec();
  return commands.map((c) => c.action).sort();
}

test('confirming a proposed match on the website asks the bot to sync rank roles', async () => {
  const id = await newMatch('pending');
  await post(ADMIN, `/${id}/confirm`, { winner: 'A' });
  assert.deepEqual(await queuedFor(id), ['syncroles']);
});

test('confirming a game in progress on the website also clears its channels', async () => {
  const id = await newMatch('inProgress');
  await post(ADMIN, `/${id}/confirm`, { winner: 'A' });
  assert.deepEqual(await queuedFor(id), ['cleanup', 'syncroles']);
});

test('recording a result in the team builder asks the bot to sync rank roles', async () => {
  const teamA = [(await newPlayer())._id.toString()];
  const teamB = [(await newPlayer())._id.toString()];
  const { match } = await post(ADMIN, '/', { teamA, teamB, winner: 'B' });
  assert.deepEqual(await queuedFor(match._id), ['syncroles']);
});

test('reversing a match syncs rank roles without touching channels', async () => {
  const id = await newMatch('inProgress');
  await post(BOT, `/${id}/confirm`, { winner: 'A' });
  await post(ADMIN, `/${id}/reverse`);
  assert.deepEqual(await queuedFor(id), ['syncroles']);
});

test('a match the bot confirms queues nothing, because the bot syncs it itself', async () => {
  const id = await newMatch('inProgress');
  await post(BOT, `/${id}/confirm`, { winner: 'A' });
  assert.deepEqual(await queuedFor(id), []);
});
