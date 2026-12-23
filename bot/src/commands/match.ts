import {
    MessageFlags,
    SlashCommandBuilder,
    type AutocompleteInteraction,
    type ChatInputCommandInteraction,
    type SlashCommandSubcommandBuilder,
} from 'discord.js';
import type { Command } from './types.js';
import { apiGetMatches, type ApiMatch } from '../api.js';
import { closeMatchVotes, closeVote, pickWinnerEphemeral, voteKey } from '../discord/votes.js';
import { performAction } from './matchActions.js';
import { matchLabel } from '../matchLabel.js';
import { allowedStates, loadMatchRequest, type MatchRequest } from './matchRequest.js';
import { openVote } from './matchVoting.js';

//Discord drops an autocomplete that takes over 3 seconds
const AUTOCOMPLETE_TIMEOUT_MS = 2_000;

const subcommand = (name: string, description: string, matchDescription: string) => (s: SlashCommandSubcommandBuilder) =>
    s
        .setName(name)
        .setDescription(description)
        .addStringOption((o) =>
            o.setName('match').setDescription(matchDescription).setRequired(true).setAutocomplete(true),
        );

const confirmSubcommand = (s: SlashCommandSubcommandBuilder) =>
    subcommand('confirm', 'Confirm the winner (applies MMR), return players to Lobby, delete channels', 'Match')(s)
        .addStringOption((o) =>
            o
                .setName('winner')
                .setDescription('Winning team (leave empty to auto-detect from Riot match history)')
                .setRequired(false)
                .addChoices({ name: 'Team A', value: 'A' }, { name: 'Team B', value: 'B' }),
        );

const data = new SlashCommandBuilder()
    .setName('match')
    .setDescription('Run inhouse voice channels for a proposed match')
    .addSubcommand(subcommand('setup', 'Start a proposed match: create the channels and send players to their team channels', 'Proposed match'))
    .addSubcommand(subcommand('split', 'Move players (back) into their team channels', 'In-progress match'))
    .addSubcommand(confirmSubcommand)
    .addSubcommand(subcommand('cancel', 'Stop an in-progress game: back to proposed, players to Lobby, channels deleted', 'In-progress match'))
    .addSubcommand(subcommand('delete', 'Delete a match entirely (proposals: proposer/admin/vote; in-progress: admin/unanimous)', 'Match'))
    .addSubcommand(subcommand('join', 'Bring everyone back into the shared Game Comms channel', 'In-progress match'));

async function runAsAdmin(request: MatchRequest): Promise<void> {
    const { interaction, guild, sub, match, label, players, autoDetected } = request;
    const winner =
        sub === 'confirm' && !request.winner ? await pickWinnerEphemeral(interaction, label) : request.winner;
    if (winner === null) return;

    const closeMessage = `Vote closed, an admin ran \`/match ${sub}\` for ${label} directly.`;
    if (sub === 'confirm' || sub === 'delete') closeMatchVotes(match._id, closeMessage);
    else closeVote(voteKey(match._id, sub), closeMessage);

    const summary = await performAction(guild, sub, match, players, winner);
    await interaction.editReply({
        content: autoDetected ? `🔎 Winner auto detected from Riot match history.\n${summary}` : summary,
        components: [],
    });
}

async function deleteOwnProposal({ interaction, guild, sub, match, label, players }: MatchRequest): Promise<void> {
    closeMatchVotes(match._id, `Vote closed, the proposer deleted ${label}.`);
    const summary = await performAction(guild, sub, match, players);
    await interaction.editReply({ content: summary, components: [] });
}

async function confirmDetectedWinner(request: MatchRequest): Promise<void> {
    const { interaction, guild, sub, match, label, players, winner } = request;
    closeMatchVotes(match._id, `**${label}** was auto confirmed from Riot match history.`);
    const summary = await performAction(guild, sub, match, players, winner);
    const channel = interaction.channel;
    if (channel?.isSendable()) {
        await channel
            .send(`🔎 Riot match history shows **Team ${winner}** won **${label}**.\n${summary}`)
            .catch(() => undefined);
    }
    await interaction.editReply(`✔️ Auto confirmed, Team ${winner} won ${label}.`);
}

function isOwnProposal({ interaction, match }: MatchRequest): boolean {
    return match.status === 'pending' && match.proposedByDiscordId === interaction.user.id;
}

async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const guild = interaction.guild;
    if (!guild) {
        await interaction.reply({ content: '❌ Use this in a server.', flags: MessageFlags.Ephemeral });
        return;
    }
    //Discord drops an interaction that is not acknowledged within 3 seconds
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const request = await loadMatchRequest(interaction, guild);
    if (!request) return;
    if (request.admin) await runAsAdmin(request);
    else if (request.sub === 'delete' && isOwnProposal(request)) await deleteOwnProposal(request);
    else if (request.autoDetected) await confirmDetectedWinner(request);
    else await openVote(request);
}

async function autocomplete(interaction: AutocompleteInteraction): Promise<void> {
    if (!interaction.guildId) {
        await interaction.respond([]);
        return;
    }
    const focused = interaction.options.getFocused().toLowerCase();
    const states = allowedStates(interaction.options.getSubcommand(false));
    const matches = await apiGetMatches(interaction.guildId, AUTOCOMPLETE_TIMEOUT_MS).catch(() => [] as ApiMatch[]);
    const choices = matches
        .filter((m) => states.includes(m.status))
        .map((m) => {
            const playing = m.status === 'inProgress' ? ' • in game' : '';
            return { name: `${matchLabel(m)} (${m.teamA.length}v${m.teamB.length})${playing}`.slice(0, 100), value: m._id };
        })
        .filter((c) => c.name.toLowerCase().includes(focused))
        .slice(0, 25);
    await interaction.respond(choices);
}

export const match: Command = { data, execute, autocomplete };
