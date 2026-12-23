import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import type { ChatInputCommandInteraction } from 'discord.js';

Object.assign(process.env, { DISCORD_TOKEN: 'test', DISCORD_CLIENT_ID: 'test', BOT_TOKEN: 'test' });
const { link } = await import('../src/commands/link.js');

const realFetch = globalThis.fetch;
afterEach(() => {
    globalThis.fetch = realFetch;
});

const refuse = (status: number, error: string) => Response.json({ error }, { status });

//Follows the server's own rules: one player per Discord account, and a linked player cannot be taken
function backend(links: Record<string, string | null>) {
    const player = (id: string) => ({ id, displayName: id, gamesPlayed: 0, discordUserId: links[id] ?? undefined, rank: { tier: 'GOLD', label: 'Gold' } });
    globalThis.fetch = async (url, init) => {
        const path = new URL(String(url)).pathname;
        if (path.endsWith('/matches')) return Response.json({ matches: [] });
        const id = path.match(/\/players\/(.+)\/discord$/)?.[1];
        if (!id) return Response.json({ players: Object.keys(links).map(player) });
        if (!(id in links)) return refuse(404, 'Player not found.');
        const { discordUserId } = JSON.parse(String(init?.body)) as { discordUserId: string | null };
        if (discordUserId) {
            if (links[id] && links[id] !== discordUserId) return refuse(409, 'This player is already linked.');
            if (Object.entries(links).some(([other, user]) => other !== id && user === discordUserId)) {
                return refuse(409, 'That Discord account is already linked to another player.');
            }
        }
        links[id] = discordUserId;
        return Response.json({ player: player(id) });
    };
}

async function runLink(choice: string): Promise<string> {
    let reply = '';
    await link.execute({
        guildId: 'guild',
        guild: null,
        user: { id: 'ann' },
        options: { getString: () => choice },
        deferReply: async () => undefined,
        editReply: async (text: string) => { reply = text; },
    } as unknown as ChatInputCommandInteraction);
    return reply;
}

test('a move to a player who does not exist keeps the old link', async () => {
    const links = { old: 'ann', fresh: null };
    backend(links);
    assert.match(await runLink('a typed name'), /^❌.*Player not found/);
    assert.deepEqual(links, { old: 'ann', fresh: null });
});

test('a move to a player someone else holds keeps the old link', async () => {
    const links = { old: 'ann', taken: 'bob' };
    backend(links);
    assert.match(await runLink('taken'), /^❌.*already linked/);
    assert.deepEqual(links, { old: 'ann', taken: 'bob' });
});

test('an accepted move leaves only the new link', async () => {
    const links = { old: 'ann', fresh: null };
    backend(links);
    assert.match(await runLink('fresh'), /^✔️.*fresh.*moved from \*\*old\*\*/);
    assert.deepEqual(links, { old: null, fresh: 'ann' });
});
