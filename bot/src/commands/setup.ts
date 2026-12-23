import { MessageFlags, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import type { Command } from './types.js';
import { guidePosts, joinLink } from './serverGuide.js';
import { isAdmin } from '../discord/guards.js';
import { ensureAllRoles } from '../discord/roles.js';
import { ensureCommandsChannel, ensureInfoChannel, replaceBotPosts } from '../discord/setupChannels.js';
import { setupProblem } from '../discord/setupChecks.js';
import { ensureLobbyChannel } from '../discord/voice.js';
import { apiRegisterServer } from '../api.js';
import { config } from '../config.js';

const data = new SlashCommandBuilder()
    .setName('setup')
    .setDescription('Create the rank roles + the commands and info channels (admin)')
    .addStringOption((o) =>
        o
            .setName('password')
            .setDescription('Website admin password: owner only (set on first setup, same option to change it)')
            .setRequired(false)
            .setMinLength(4)
            .setMaxLength(128),
    )
    .addBooleanOption((o) =>
        o
            .setName('rotate_key')
            .setDescription('Generate a fresh server key, invalidating the old one (owner-only)')
            .setRequired(false),
    );

interface Registration {
    serverKey: string;
    created: boolean;
    rotatedKey?: boolean;
    passwordChanged: boolean;
}

async function register(interaction: ChatInputCommandInteraction, guild: Guild): Promise<Registration> {
    const password = interaction.options.getString('password') ?? undefined;
    const registered = await apiRegisterServer(guild.id, {
        guildName: guild.name,
        ownerId: guild.ownerId,
        invokerId: interaction.user.id,
        password,
        rotateKey: interaction.options.getBoolean('rotate_key') ?? false,
    });
    return { ...registered, passwordChanged: Boolean(password) };
}

function registrationFailed(reason: string): string {
    return (
        `❌ Couldn't register this server with the backend: ${reason}\n` +
        `The **server owner** must run \`/setup password:<website admin password>\` once. That becomes this server's website admin login. ` +
        `Other admins can rerun \`/setup\` (no password) any time to repair roles/channels.`
    );
}

function websiteNote({ serverKey, created, rotatedKey, passwordChanged }: Registration): string {
    const link = joinLink(serverKey);
    if (created) {
        return (
            `**Website access for this server**: one-click link \`${link}\` (also posted in **#${config.INFO_CHANNEL_NAME}**). ` +
            `Members click it to see this server's data; admins then unlock with the password you just set.`
        );
    }
    if (rotatedKey) {
        const passwordNote = passwordChanged ? '(website admin password also updated, old logins signed out).' : '';
        return `Server key **rotated**. The old link no longer works, reshare: \`${link}\` ${passwordNote}`;
    }
    if (passwordChanged) {
        return `Website admin password **updated**. Existing website logins are signed out. Server link (unchanged): \`${link}\`.`;
    }
    return `Server already registered. Link: \`${link}\`. (Owner only: \`/setup password:<new>\` changes the password, \`/setup rotate_key:true\` rotates the key.)`;
}

function setupSummary(note: string): string {
    return (
        `✔️ Ready: created the **${config.ADMIN_ROLE_NAME}** admin role, the **${config.LINKED_ROLE_NAME}** role, 10 rank roles, **#${config.COMMANDS_CHANNEL_NAME}**, **#${config.INFO_CHANNEL_NAME}** (website + signup + match lifecycle + command guide), and the **${config.LOBBY_CHANNEL_NAME}** voice channel.\n\n` +
        `${note}\n\n` +
        `Give **${config.ADMIN_ROLE_NAME}** to anyone who should run admin commands without "Manage Server".\n\n` +
        `**#${config.COMMANDS_CHANNEL_NAME}** is the commands channel: slash commands ONLY work there (signup via /link included), ` +
        `normal messages are autodeleted, and match votes are posted there so they can't get buried.\n\n` +
        `**One manual step to gate the server:** Server Settings → Roles → **@everyone** → turn **OFF** "View Channels".\n` +
        `Unlinked members will then only see **#${config.COMMANDS_CHANNEL_NAME}**. Running **/link** there grants the ` +
        `**${config.LINKED_ROLE_NAME}** role (which has View Channels) plus their rank role, unlocking the server.\n` +
        `_(Make sure the bot's own role sits ABOVE the rank roles so it can assign them.)_`
    );
}

async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const guild = interaction.guild;
    if (!guild || !(await isAdmin(interaction))) {
        await interaction.reply({ content: '❌ Admins only.', flags: MessageFlags.Ephemeral });
        return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    let registration: Registration;
    try {
        registration = await register(interaction, guild);
    } catch (err) {
        await interaction.editReply(registrationFailed((err as Error).message));
        return;
    }
    const problem = setupProblem(guild);
    if (problem) {
        await interaction.editReply(problem);
        return;
    }

    await ensureAllRoles(guild);
    await ensureLobbyChannel(guild);
    const commands = await ensureCommandsChannel(guild);
    const info = await ensureInfoChannel(guild);
    await replaceBotPosts(info, guidePosts(commands.id, registration.serverKey));
    await interaction.editReply(setupSummary(websiteNote(registration)));
}

export const setup: Command = { data, execute };
