import { MessageFlags, SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import type { Command } from './types.js';
import { apiGetPlayers, apiInjectRiotPlayer, apiLinkDiscord, type ApiPlayer } from '../api.js';
import { syncMemberRoles } from '../discord/roles.js';
import { isInOpenMatch } from './openMatch.js';

//Marks a choice that creates this Riot ID instead of linking an existing player
const CREATE_PREFIX = 'new:';

//Moving to a fresh account after playing would dodge a bad MMR streak
async function hasPlayed(guildId: string, player: ApiPlayer, discordUserId: string): Promise<boolean> {
    const inOpenMatch = await isInOpenMatch(guildId, player, discordUserId);
    return inOpenMatch || player.gamesPlayed > 0;
}

async function createPlayer(guildId: string, riotId: string, discordUserId: string): Promise<string> {
    const hash = riotId.lastIndexOf('#');
    if (hash <= 0 || hash === riotId.length - 1) {
        throw new Error('To create a new player, type your Riot ID as `Name#Tag`, e.g. `Faker#KR1`.');
    }
    const gameName = riotId.slice(0, hash).trim();
    const tagLine = riotId.slice(hash + 1).trim();
    try {
        return (await apiInjectRiotPlayer(guildId, gameName, tagLine, discordUserId)).id;
    } catch (err) {
        if (!/already/i.test((err as Error).message)) throw err;
        throw new Error('That Riot account is already on the roster. Start typing its name and pick it from the list instead.');
    }
}

//The server allows one player per Discord account, so the old link has to go first
async function moveLink(guildId: string, fromId: string, toId: string, discordUserId: string): Promise<ApiPlayer> {
    await apiLinkDiscord(guildId, fromId, null);
    try {
        return await apiLinkDiscord(guildId, toId, discordUserId);
    } catch (err) {
        await apiLinkDiscord(guildId, fromId, discordUserId);
        throw err;
    }
}

async function grantRoles({ guild, user }: ChatInputCommandInteraction, player: ApiPlayer): Promise<string> {
    if (!guild) return '';
    const member = await guild.members.fetch(user.id);
    const rank = await syncMemberRoles(guild, member, player.rank.tier);
    return ` You now have access and the **${rank}** role.`;
}

async function linkTo(interaction: ChatInputCommandInteraction, guildId: string, choice: string): Promise<string> {
    const userId = interaction.user.id;
    const creating = choice.startsWith(CREATE_PREFIX);
    const current = (await apiGetPlayers(guildId)).find((p) => p.discordUserId === userId);
    const locked = current ? await hasPlayed(guildId, current, userId) : false;
    if (current && locked && current.id !== choice) {
        return (
            `❌ You've already played on **${current.displayName}**, so you can't switch your link to another account` +
            ` (that would dodge your MMR). Ask an admin if you genuinely need to move it.`
        );
    }

    const targetId = creating
        ? await createPlayer(guildId, choice.slice(CREATE_PREFIX.length).trim(), userId)
        : choice;
    const moving = current && current.id !== targetId;
    const player = moving
        ? await moveLink(guildId, current.id, targetId, userId)
        : await apiLinkDiscord(guildId, targetId, userId);

    const createdNote = creating ? ' (new player created)' : '';
    const movedNote = moving ? ` (moved from **${current.displayName}**)` : '';
    const roleNote = await grantRoles(interaction, player);
    const poolNote = creating
        ? ` Champ pool auto-detected as **${player.champPool}**. Change it with /update.`
        : '';
    return `✔️ Linked to **${player.displayName}**${createdNote}${movedNote}.${roleNote}${poolNote}`;
}

export const link: Command = {
    data: new SlashCommandBuilder()
        .setName('link')
        .setDescription('Link your Discord to your player, or type your Riot ID to create it')
        .addStringOption((o) =>
            o
                .setName('player')
                .setDescription('Pick your player, or type your Riot ID (Name#Tag) to create it')
                .setRequired(true)
                .setAutocomplete(true),
        ),

    async execute(interaction) {
        const { guildId } = interaction;
        if (!guildId) {
            await interaction.reply({ content: '❌ Use this in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const choice = interaction.options.getString('player', true);
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        try {
            await interaction.editReply(await linkTo(interaction, guildId, choice));
        } catch (err) {
            await interaction.editReply(`❌ ${(err as Error).message}`);
        }
    },

    async autocomplete(interaction) {
        if (!interaction.guildId) {
            await interaction.respond([]);
            return;
        }
        const focused = interaction.options.getFocused();
        const lower = focused.toLowerCase();
        //Discord drops an autocomplete that takes longer than about 3 seconds
        const players = await apiGetPlayers(interaction.guildId, 2_000).catch(() => []);
        const unlinked = players.filter((p) => !p.discordUserId);
        const matches = unlinked.filter((p) => p.displayName.toLowerCase().includes(lower));

        const choices = matches
            .slice(0, 24)
            .map((p) => ({ name: `${p.displayName} (${p.rank.label})`.slice(0, 100), value: p.id }));

        const looksLikeRiotId = focused.includes('#') && !focused.endsWith('#') && !focused.startsWith('#');
        const exactExists = unlinked.some((p) => p.displayName.toLowerCase() === lower);
        if (looksLikeRiotId && !exactExists) {
            choices.unshift({ name: `➕ Create & link: ${focused}`.slice(0, 100), value: `${CREATE_PREFIX}${focused}`.slice(0, 100) });
        }
        await interaction.respond(choices.slice(0, 25));
    },
};
