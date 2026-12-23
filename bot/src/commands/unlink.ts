import { MessageFlags, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import type { Command } from './types.js';
import { apiDeletePlayer, apiGetPlayers, apiLinkDiscord, type ApiPlayer } from '../api.js';
import { isAdmin } from '../discord/guards.js';
import { clearMemberRoles } from '../discord/roles.js';
import { isInOpenMatch } from './openMatch.js';

async function clearRoles(guild: Guild | null, discordUserId: string): Promise<void> {
    if (!guild) return;
    const member = await guild.members.fetch(discordUserId).catch(() => null);
    if (member) await clearMemberRoles(member).catch(() => undefined);
}

async function unlinkOther(
    interaction: ChatInputCommandInteraction,
    guildId: string,
    target: ApiPlayer | undefined,
): Promise<string> {
    if (!(await isAdmin(interaction))) {
        return '❌ Only admins can unlink another player. Use `/unlink` with no option to unlink yourself.';
    }
    if (!target) return '❌ Player not found.';
    const { discordUserId } = target;
    await apiLinkDiscord(guildId, target.id, null);
    if (discordUserId) await clearRoles(interaction.guild, discordUserId);
    return `✔️ Unlinked **${target.displayName}**${discordUserId ? ' and removed their roles' : ''}.`;
}

async function unlinkSelf(
    interaction: ChatInputCommandInteraction,
    guildId: string,
    mine: ApiPlayer | undefined,
): Promise<string> {
    const { guild, user } = interaction;
    if (!mine) {
        await clearRoles(guild, user.id);
        return "You weren't linked to a player, cleared any leftover roles. Run /link to connect the right player.";
    }
    const inOpenMatch = await isInOpenMatch(guildId, mine, user.id);
    if (mine.gamesPlayed === 0 && !inOpenMatch) {
        await apiDeletePlayer(guildId, mine.id);
        await clearRoles(guild, user.id);
        return `✔️ Removed **${mine.displayName}** from the roster and unlinked you. Run /link to add yourself again.`;
    }
    if (!(await isAdmin(interaction))) {
        return `❌ You've already played games${inOpenMatch ? ' / have an open match' : ''}, so you can't remove yourself, ask an admin.`;
    }
    await apiLinkDiscord(guildId, mine.id, null);
    await clearRoles(guild, user.id);
    return `✔️ Unlinked you from **${mine.displayName}** (ladder history kept; delete it from the website if needed).`;
}

export const unlink: Command = {
    data: new SlashCommandBuilder()
        .setName('unlink')
        .setDescription('Unlink yourself (removes the entry if you have no games yet); admins can unlink anyone')
        .addStringOption((o) =>
            o
                .setName('player')
                .setDescription('(admin) the player to unlink')
                .setRequired(false)
                .setAutocomplete(true),
        ),

    async execute(interaction) {
        const { guildId } = interaction;
        if (!guildId) {
            await interaction.reply({ content: '❌ Use this in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const chosenId = interaction.options.getString('player');
        const players = await apiGetPlayers(guildId);
        const reply = chosenId
            ? await unlinkOther(interaction, guildId, players.find((p) => p.id === chosenId))
            : await unlinkSelf(interaction, guildId, players.find((p) => p.discordUserId === interaction.user.id));
        await interaction.editReply(reply);
    },

    async autocomplete(interaction) {
        if (!interaction.guildId) {
            await interaction.respond([]);
            return;
        }
        const focused = interaction.options.getFocused().toLowerCase();
        //Discord drops an autocomplete that takes longer than about 3 seconds
        const players = await apiGetPlayers(interaction.guildId, 2_000).catch(() => []);
        const choices = players
            .filter((p) => p.discordUserId)
            .filter((p) => p.displayName.toLowerCase().includes(focused))
            .slice(0, 25)
            .map((p) => ({ name: p.displayName.slice(0, 100), value: p.id }));
        await interaction.respond(choices);
    },
};
