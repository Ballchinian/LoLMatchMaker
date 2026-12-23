import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Collection, PermissionFlagsBits, PermissionsBitField, type Guild } from 'discord.js';
import type { ApiMatch, ApiPlayer } from '../src/api.js';

Object.assign(process.env, { DISCORD_TOKEN: 'test', DISCORD_CLIENT_ID: 'test', BOT_TOKEN: 'test' });
const { performAction } = await import('../src/commands/matchActions.js');

const permissions = new PermissionsBitField([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect]);
const ROLES = new Collection(
    ['Linked', 'Gold', 'Platinum', 'Regular'].map((name) => [name, { id: name, name, permissions }] as const),
);

function newMember(names: string[], refuses = false) {
    const roles = {
        cache: ROLES.filter((r) => names.includes(r.name)),
        set: async (ids: string[]) => {
            if (refuses) throw new Error('Missing Permissions');
            roles.cache = ROLES.filter((r) => ids.includes(r.id));
        },
    };
    return { roles, names: () => [...roles.cache.keys()].sort() };
}

function guildOf(members: Record<string, ReturnType<typeof newMember>>): Guild {
    return {
        id: 'guild',
        name: 'Guild',
        roles: { cache: ROLES },
        members: {
            fetch: async (id: string) => {
                if (!members[id]) throw new Error('Unknown Member');
                return members[id];
            },
        },
    } as unknown as Guild;
}

const player = (id: string, tier: string, discordUserId?: string) =>
    ({ id, displayName: id, discordUserId, rank: { tier, label: tier } }) as ApiPlayer;
const entry = (id: string) => ({ player: id, displayName: id, mmrAtCreate: 1500 });

const match: ApiMatch = {
    _id: 'match1',
    status: 'confirmed',
    name: 'Feral Scuttle',
    teamA: [entry('ann')],
    teamB: [entry('bob'), entry('unlinked')],
    winner: 'A',
    createdAt: '2026-01-01T00:00:00Z',
};

test('players in the match swap their old rank role for the new one, and nobody else changes', async () => {
    const ann = newMember(['Linked', 'Gold', 'Regular']);
    const bob = newMember(['Linked', 'Platinum']);
    const other = newMember(['Linked', 'Gold']);
    const guild = guildOf({ 'd-ann': ann, 'd-bob': bob, 'd-other': other });
    const players = [
        player('ann', 'PLATINUM', 'd-ann'),
        player('bob', 'GOLD', 'd-bob'),
        player('unlinked', 'GOLD'),
        player('other', 'PLATINUM', 'd-other'),
    ];

    const reply = await performAction(guild, 'syncroles', match, players);

    assert.match(reply, /^✔️/);
    assert.deepEqual(ann.names(), ['Linked', 'Platinum', 'Regular']);
    assert.deepEqual(bob.names(), ['Gold', 'Linked']);
    assert.deepEqual(other.names(), ['Gold', 'Linked']);
});

test('a role Discord refuses is reported, and the other players still get theirs', async () => {
    const ann = newMember(['Linked', 'Gold'], true);
    const bob = newMember(['Linked', 'Platinum']);
    const players = [player('ann', 'PLATINUM', 'd-ann'), player('bob', 'GOLD', 'd-bob')];

    const reply = await performAction(guildOf({ 'd-ann': ann, 'd-bob': bob }), 'syncroles', match, players);

    assert.match(reply, /^❌/);
    assert.deepEqual(bob.names(), ['Gold', 'Linked']);
});
