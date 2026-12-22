import type { ChatInputCommandInteraction, Guild } from 'discord.js';
import { apiDetectWinner, apiGetMatches, apiGetPlayers, type ApiMatch, type ApiPlayer } from '../api';
import { isAdmin } from '../discord/guards';

export interface MatchRequest {
    interaction: ChatInputCommandInteraction;
    guild: Guild;
    sub: string;
    match: ApiMatch;
    label: string;
    players: ApiPlayer[];
    admin: boolean;
    //confirm only; undefined when neither given nor detected
    winner?: 'A' | 'B';
    autoDetected: boolean;
}

const ALLOWED_STATES: Record<string, ApiMatch['status'][]> = {
    setup: ['pending'],
    split: ['inProgress'],
    join: ['inProgress'],
    cancel: ['inProgress'],
    delete: ['pending', 'inProgress'],
    confirm: ['pending', 'inProgress'],
};

export function allowedStates(sub: string | null): ApiMatch['status'][] {
    return ALLOWED_STATES[sub ?? ''] ?? [];
}

export function matchLabel(match: ApiMatch): string {
    return match.name ?? `#${match._id.slice(-4)}`;
}

async function findWinner(interaction: ChatInputCommandInteraction, guildId: string, matchId: string) {
    const given = interaction.options.getString('winner') as 'A' | 'B' | null;
    if (given) return { winner: given, autoDetected: false };
    const detected = await apiDetectWinner(guildId, matchId).catch(() => null);
    return { winner: detected?.winner, autoDetected: detected !== null };
}

export async function loadMatchRequest(
    interaction: ChatInputCommandInteraction,
    guild: Guild,
): Promise<MatchRequest | null> {
    const sub = interaction.options.getSubcommand();
    const matchId = interaction.options.getString('match', true);
    const admin = await isAdmin(interaction);

    const match = (await apiGetMatches(guild.id)).find((m) => m._id === matchId);
    if (!match) {
        await interaction.editReply('❌ Match not found.');
        return null;
    }
    const states = allowedStates(sub);
    if (!states.includes(match.status)) {
        await interaction.editReply(
            `❌ That match is **${match.status}**, \`/match ${sub}\` needs a ${states.join(' or ')} match.`,
        );
        return null;
    }

    const players = await apiGetPlayers(guild.id);
    const result = sub === 'confirm' ? await findWinner(interaction, guild.id, matchId) : { autoDetected: false };
    return { interaction, guild, sub, match, label: matchLabel(match), players, admin, ...result };
}
