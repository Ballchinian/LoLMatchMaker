import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { ChannelType, Collection, type Guild } from 'discord.js';
import type { ApiMatch } from '../src/api.js';

Object.assign(process.env, { DISCORD_TOKEN: 'test', DISCORD_CLIENT_ID: 'test', BOT_TOKEN: 'test' });
const { performAction } = await import('../src/commands/matchActions.js');

const realFetch = globalThis.fetch;
afterEach(() => {
    globalThis.fetch = realFetch;
});

const game: ApiMatch = {
    _id: 'match1',
    status: 'inProgress',
    name: 'Feral Scuttle',
    teamA: [],
    teamB: [],
    winner: null,
    createdAt: '2026-01-01T00:00:00Z',
};

function backend(stop: () => Response, statusAfterwards: ApiMatch['status']): void {
    globalThis.fetch = async (url) =>
        String(url).endsWith('/stop')
            ? stop()
            : Response.json({ matches: [{ ...game, status: statusAfterwards }] });
}

function guildWithGame() {
    const player = { user: { tag: 'player' }, voice: { channelId: 'teamA', setChannel: async (id: string) => { player.voice.channelId = id; } } };
    const cache = new Collection<string, unknown>();
    const addVoice = (id: string, name: string, members: string[] = []) =>
        cache.set(id, {
            id,
            name,
            type: ChannelType.GuildVoice,
            members: new Map(members.map((m) => [m, player])),
            delete: async () => cache.delete(id),
        });
    addVoice('lobby', 'Lobby');
    addVoice('teamA', '🏹 Feral Scuttle: Team A', ['player']);
    addVoice('teamB', '🔪 Feral Scuttle: Team B');

    const guild = {
        id: 'guild',
        name: 'Guild',
        channels: { cache, fetch: async (id: string) => cache.get(id) ?? null },
        members: { fetch: async () => player },
    } as unknown as Guild;
    return { guild, player, channels: () => [...cache.keys()] };
}

test('a cancel the server refuses says so and leaves the game running', async () => {
    const { guild, player, channels } = guildWithGame();
    backend(() => Response.json({ error: 'Database is down' }, { status: 503 }), 'inProgress');

    const reply = await performAction(guild, 'cancel', game, []);

    assert.match(reply, /^❌.*Database is down/);
    assert.deepEqual(channels(), ['lobby', 'teamA', 'teamB']);
    assert.equal(player.voice.channelId, 'teamA');
});

test('a cancel returns players to the lobby and removes the match channels', async () => {
    const { guild, player, channels } = guildWithGame();
    backend(() => Response.json({ match: { ...game, status: 'pending' } }), 'pending');

    const reply = await performAction(guild, 'cancel', game, []);

    assert.match(reply, /^✔️/);
    assert.deepEqual(channels(), ['lobby']);
    assert.equal(player.voice.channelId, 'lobby');
});

test('a cancel that went through despite a lost reply still cleans up', async () => {
    const { guild, channels } = guildWithGame();
    backend(() => { throw new Error('timeout'); }, 'pending');

    const reply = await performAction(guild, 'cancel', game, []);

    assert.match(reply, /^✔️/);
    assert.deepEqual(channels(), ['lobby']);
});
