import { apiGetMatches, type ApiMatch, type ApiPlayer } from '../api.js';

export async function isInOpenMatch(guildId: string, player: ApiPlayer, discordUserId: string): Promise<boolean> {
    const matches = await apiGetMatches(guildId).catch((): ApiMatch[] => []);
    return matches.some(
        (m) =>
            (m.status === 'pending' || m.status === 'inProgress') &&
            ([...m.teamA, ...m.teamB].some((e) => e.player === player.id) || m.proposedByDiscordId === discordUserId),
    );
}
