import { BOT } from './support/testTokens';
import assert from 'node:assert/strict';
import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';

const PORT = 4100;
const API = `http://127.0.0.1:${PORT}/api`;
const START_TIMEOUT_MS = 20_000;
const guildId = `startup-${Date.now()}`;

let server: ChildProcess;

function call(path: string, headers: Record<string, string>, body?: object): Promise<Response> {
  return fetch(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...headers },
    body: body && JSON.stringify(body),
  });
}

async function databaseState(): Promise<string | undefined> {
  try {
    const health = await call('/health', {});
    return ((await health.json()) as { db: string }).db;
  } catch {
    return undefined;
  }
}

before(async () => {
  server = spawn(process.execPath, ['dist/index.js'], {
    env: {
      ...process.env,
      PORT: String(PORT),
      NODE_ENV: 'production',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/lol-matchmaker-startup-test',
      //A bot with missing settings must not take the api down with it
      DISCORD_TOKEN: 'test',
      DISCORD_CLIENT_ID: '',
    },
    stdio: 'inherit',
  });
  const deadline = Date.now() + START_TIMEOUT_MS;
  while ((await databaseState()) !== 'connected') {
    assert.equal(server.exitCode, null, 'the server stopped while starting');
    assert.ok(Date.now() < deadline, 'the server did not connect to the database in time');
    await sleep(200);
  }
});

after(() => {
  server.kill();
});

test('a player added to a server is stored once and shown only with that server key', async () => {
  const bot = { authorization: `Bearer ${BOT}` };
  const registered = await call('/servers/register', bot, { guildId, guildName: 'Startup', password: 'startup-pass' });
  assert.equal(registered.status, 201);
  const { serverKey } = (await registered.json()) as { serverKey: string };

  const asGuild = { ...bot, 'x-guild-id': guildId };
  const newPlayer = { source: 'manual', displayName: 'Ahri Main', mmr: 1500 };
  assert.equal((await call('/players', asGuild, newPlayer)).status, 201);
  assert.equal((await call('/players', asGuild, newPlayer)).status, 409);

  const namesFor = async (key: string) => {
    const { players } = (await (await call('/players', { 'x-server-key': key })).json()) as {
      players: { displayName: string }[];
    };
    return players.map((p) => p.displayName);
  };
  assert.deepEqual(await namesFor(serverKey), ['Ahri Main']);
  assert.deepEqual(await namesFor('some-other-key'), []);
});

//Windows has no SIGTERM: it ends the process without telling it
test('a stop request lets the server finish by itself', { skip: process.platform === 'win32' }, async () => {
  server.kill('SIGTERM');
  const [code] = await once(server, 'exit');
  assert.equal(code, 0);
});
