import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mock, test } from 'node:test';
import { setImmediate as flush } from 'node:timers/promises';
import { ButtonStyle, type SendableChannels } from 'discord.js';
import { closeVote, isVoteRunning, runVote } from '../../src/bot/discord/votes.js';

mock.timers.enable({ apis: ['setTimeout'] });

class Collector extends EventEmitter {
    private ended = false;
    stop(reason = 'user') {
        if (this.ended) return;
        this.ended = true;
        this.emit('end', new Map(), reason);
    }
}

function startVote(key: string) {
    const collector = new Collector();
    const pollTexts: string[] = [];
    const threadCalls: string[] = [];
    const decided: string[] = [];
    let threadReady!: () => void;
    const thread = {
        setLocked: async () => threadCalls.push('locked'),
        setArchived: async () => threadCalls.push('archived'),
        delete: async () => threadCalls.push('deleted'),
    };
    const poll = {
        createMessageComponentCollector: () => collector,
        startThread: () => new Promise((resolve) => { threadReady = () => resolve(thread); }),
        edit: async ({ content }: { content: string }) => pollTexts.push(content),
        delete: async () => undefined,
    };
    const finished = runVote({
        channel: { send: async () => poll } as unknown as SendableChannels,
        key,
        content: 'Cancel the match?',
        threadName: 'chat',
        eligible: new Set(['ann', 'bob']),
        votesNeeded: 2,
        options: [
            { id: 'approve', label: 'Approve', emoji: '✔️', style: ButtonStyle.Success },
            { id: 'reject', label: 'Reject', emoji: '❌', style: ButtonStyle.Danger },
        ],
        onDecided: async (id) => {
            decided.push(id);
            return `decided ${id}`;
        },
        expiredText: 'expired',
    });
    const click = (userId: string) => {
        const ignore = async () => undefined;
        collector.emit('collect', { user: { id: userId }, customId: 'vote-approve', reply: ignore, update: ignore, followUp: ignore });
    };
    return { finished, click, createThread: () => threadReady(), pollTexts, threadCalls, decided };
}

test('a vote closed while its thread is being created is closed for good', async () => {
    const vote = startVote('match:cancel');
    await flush();
    closeVote('match:cancel', 'An admin cancelled the match.');
    vote.createThread();
    await vote.finished;
    await flush();

    assert.equal(isVoteRunning('match:cancel'), false);
    assert.equal(vote.pollTexts.length, 1);
    assert.match(vote.pollTexts[0] ?? '', /An admin cancelled the match\./);
    assert.deepEqual(vote.threadCalls, ['locked', 'archived']);
});

test('votes cast while the thread is being created count', async () => {
    const vote = startVote('match:setup');
    await flush();
    vote.click('ann');
    vote.createThread();
    await vote.finished;
    vote.click('bob');
    await flush();

    assert.deepEqual(vote.decided, ['approve']);
    assert.equal(isVoteRunning('match:setup'), false);
});
