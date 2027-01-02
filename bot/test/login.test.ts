import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { setImmediate as flush } from 'node:timers/promises';
import { type Client, DiscordjsError, DiscordjsErrorCodes, Events } from 'discord.js';

Object.assign(process.env, { DISCORD_TOKEN: 'test', DISCORD_CLIENT_ID: 'test', BOT_TOKEN: 'test' });
const { createClient } = await import('../src/client.js');
const { logIn } = await import('../src/login.js');

mock.timers.enable({ apis: ['setTimeout'] });
mock.method(console, 'error', () => undefined);

const HOUR_MS = 60 * 60_000;
const connected = {} as Client;

test('a login that fails is tried again until Discord answers', async () => {
    let attempts = 0;
    const result = logIn(async () => {
        attempts += 1;
        if (attempts < 3) throw new Error('getaddrinfo ENOTFOUND discord.com');
        return connected;
    });
    await flush();
    assert.equal(attempts, 1, 'a failed login must not be repeated straight away');
    mock.timers.tick(HOUR_MS);
    await flush();
    mock.timers.tick(HOUR_MS);
    assert.equal(await result, connected);
    assert.equal(attempts, 3);
});

test('a token Discord refuses is not sent again', async () => {
    let attempts = 0;
    const result = await logIn(async () => {
        attempts += 1;
        throw new DiscordjsError(DiscordjsErrorCodes.TokenInvalid);
    });
    mock.timers.tick(HOUR_MS);
    await flush();
    assert.equal(result, null);
    assert.equal(attempts, 1);
});

test('a lost Discord connection does not stop the program', () => {
    createClient().emit(Events.Error, new Error('read ECONNRESET'));
});
