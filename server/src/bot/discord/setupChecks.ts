import { ChannelType, PermissionFlagsBits, type CategoryChannel, type Guild, type TextChannel } from 'discord.js';
import { config } from '../config.js';
import { findTextChannel } from './setupChannels.js';

//Discord rejects a channel edit that grants a permission the bot itself lacks
const REQUIRED_PERMISSIONS: Array<[bigint, string]> = [
    [PermissionFlagsBits.ManageRoles, 'Manage Roles'],
    [PermissionFlagsBits.ManageChannels, 'Manage Channels'],
    [PermissionFlagsBits.ManageMessages, 'Manage Messages'],
    [PermissionFlagsBits.ManageThreads, 'Manage Threads'],
    [PermissionFlagsBits.CreatePublicThreads, 'Create Public Threads'],
    [PermissionFlagsBits.SendMessages, 'Send Messages'],
    [PermissionFlagsBits.SendMessagesInThreads, 'Send Messages in Threads'],
    [PermissionFlagsBits.ReadMessageHistory, 'Read Message History'],
    [PermissionFlagsBits.ViewChannel, 'View Channels'],
    [PermissionFlagsBits.Connect, 'Connect'],
    [PermissionFlagsBits.MoveMembers, 'Move Members'],
];

function missingPermissions(guild: Guild): string[] {
    return REQUIRED_PERMISSIONS
        .filter(([bit]) => !guild.members.me?.permissions.has(bit))
        .map(([, name]) => name);
}

function canManage(guild: Guild, channel: TextChannel | CategoryChannel): boolean {
    const me = guild.members.me;
    return me !== null && channel.permissionsFor(me).has([
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ManageRoles,
    ]);
}

function unmanageableChannels(guild: Guild): string[] {
    const blocked: string[] = [];
    for (const name of [config.COMMANDS_CHANNEL_NAME, config.INFO_CHANNEL_NAME]) {
        const channel = findTextChannel(guild, name);
        if (channel && !canManage(guild, channel)) blocked.push(`**#${name}**`);
    }
    const category = guild.channels.cache.find(
        (c): c is CategoryChannel => c.type === ChannelType.GuildCategory && c.name === config.INHOUSE_CATEGORY,
    );
    if (category && !canManage(guild, category)) blocked.push(`the **${config.INHOUSE_CATEGORY}** category`);
    return blocked;
}

export function setupProblem(guild: Guild): string | null {
    const missing = missingPermissions(guild);
    if (missing.length) {
        return (
            `❌ I'm missing these permissions: **${missing.join(', ')}**.\n` +
            `Server Settings → Roles → my role → enable them, then run /setup again.`
        );
    }
    const blocked = unmanageableChannels(guild);
    if (blocked.length) {
        return (
            `❌ ${blocked.join(', ')} already exist(s) but I can't see or manage it/them.\n` +
            `Either grant my role View Channel + Manage Channels + Manage Permissions in its settings, ` +
            `or delete it/them and run /setup again (I'll recreate everything).`
        );
    }
    return null;
}
