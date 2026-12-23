import { ButtonStyle, type SendableChannels } from 'discord.js';
import { apiGetMatches, apiGetPlayers } from '../api.js';
import { matchThreadName } from '../discord/matchThreads.js';
import { POLL_DURATION_MS, isVoteRunning, runVote, voteKey, votesNeededFor } from '../discord/votes.js';
import { actionDescription, performAction, resolve } from './matchActions.js';
import { allowedStates, type MatchRequest } from './matchRequest.js';

interface Ballot {
    channel: SendableChannels;
    key: string;
    eligible: Set<string>;
    votesNeeded: number;
    mentions: string;
}

const EXPIRY = `expires in ${POLL_DURATION_MS / 60_000} min`;

function linkedPlayers({ match, players }: MatchRequest): Set<string> {
    const byId = new Map(players.map((p) => [p.id, p]));
    return new Set([...resolve(match.teamA, byId).linked, ...resolve(match.teamB, byId).linked]);
}

async function performIfStillAllowed(
    { guild, sub, match, label }: MatchRequest,
    winner: 'A' | 'B' | undefined,
    passedText: string,
): Promise<string> {
    const fresh = (await apiGetMatches(guild.id)).find((m) => m._id === match._id);
    if (!fresh || !allowedStates(sub).includes(fresh.status)) {
        return `⚠️ Vote passed, but **${label}** is **${fresh?.status ?? 'deleted'}** now, nothing to do.`;
    }
    const players = await apiGetPlayers(guild.id);
    const summary = await performAction(guild, sub, fresh, players, winner);
    return `${passedText}\n${summary}`;
}

async function openWinnerVote(request: MatchRequest, ballot: Ballot): Promise<void> {
    const { interaction, label } = request;
    const { mentions, eligible, votesNeeded } = ballot;
    await runVote({
        ...ballot,
        content:
            `🗳️ <@${interaction.user.id}> wants to confirm **${label}**, but the result wasn't found in Riot match history.\n` +
            `${mentions}, who won? **${votesNeeded}** of the lobby's **${eligible.size}** linked player(s) ` +
            `for either team decides (${EXPIRY}). This applies MMR!`,
        threadName: `🗳️ ${label}, who won?`,
        options: [
            { id: 'A', label: 'Team A won', emoji: '🏆', style: ButtonStyle.Primary },
            { id: 'B', label: 'Team B won', emoji: '🏆', style: ButtonStyle.Secondary },
        ],
        onDecided: (team) => performIfStillAllowed(request, team as 'A' | 'B', `**Team ${team}** won!`),
        expiredText: `The vote on who won **${label}** expired without a majority.`,
    });
    await interaction.editReply(
        `🗳️ Winner vote opened for ${label}, first team to ${votesNeeded} vote(s) gets recorded.`,
    );
}

async function openActionVote(request: MatchRequest, ballot: Ballot): Promise<void> {
    const { interaction, sub, match, label, winner } = request;
    const { mentions, eligible, votesNeeded } = ballot;
    const starting = sub === 'setup';
    const unanimous = starting || (sub === 'delete' && match.status === 'inProgress');
    const approveNeeded = unanimous ? eligible.size : votesNeeded;
    const rule = unanimous
        ? `ALL **${eligible.size}** linked player(s) must approve; **${votesNeeded}** rejections cancel`
        : `**${votesNeeded}** of the lobby's **${eligible.size}** linked player(s) either way decides`;
    const desc = actionDescription(sub, label, winner);

    await runVote({
        ...ballot,
        content:
            `🗳️ <@${interaction.user.id}> wants to ${desc}.\n` +
            `${mentions}, vote with the buttons below. ${rule} (${EXPIRY}). Click your vote again to withdraw it.`,
        threadName: `🗳️ ${label}, match chat`,
        options: [
            { id: 'approve', label: 'Approve', emoji: '✔️', style: ButtonStyle.Success, needed: approveNeeded },
            { id: 'reject', label: 'Reject', emoji: '❌', style: ButtonStyle.Danger },
        ],
        keepThreadOptionId: starting ? 'approve' : undefined,
        persistThreadName: starting ? matchThreadName(label) : undefined,
        onDecided: async (choice) =>
            choice === 'reject'
                ? `❌ Vote failed, the request to ${desc} was rejected.`
                : performIfStillAllowed(request, winner, '🗳️ Vote passed!'),
        expiredText: `The vote to ${desc} expired without enough votes.`,
    });
    await interaction.editReply(`🗳️ Vote opened for ${label}, ${approveNeeded} ✔️ and it happens.`);
}

export async function openVote(request: MatchRequest): Promise<void> {
    const { interaction, sub, match, label, winner } = request;
    const key = voteKey(match._id, sub);
    if (isVoteRunning(key)) {
        await interaction.editReply(
            `❌ A \`/match ${sub}\` vote is already running for ${label}, wait for it to finish.`,
        );
        return;
    }
    const channel = interaction.channel;
    if (!channel?.isSendable()) {
        await interaction.editReply('❌ I can\'t post the vote in this channel.');
        return;
    }
    const eligible = linkedPlayers(request);
    if (eligible.size === 0) {
        await interaction.editReply(
            '❌ Nobody in this lobby has linked their Discord account, so there\'s no one to vote. Players should run /link.',
        );
        return;
    }

    const mentions = [...eligible].map((id) => `<@${id}>`).join(' ');
    const ballot = { channel, key, eligible, votesNeeded: votesNeededFor(eligible.size), mentions };
    if (sub === 'confirm' && !winner) await openWinnerVote(request, ballot);
    else await openActionVote(request, ballot);
}
