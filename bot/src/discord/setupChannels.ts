import { ChannelType, PermissionFlagsBits, type Guild, type OverwriteData, type TextChannel } from 'discord.js';
import { config } from '../config.js';

type Access = Pick<OverwriteData, 'allow' | 'deny'>;

//Denying Send Messages stops some Discord clients opening the "/" picker, so typing stays allowed
const COMMANDS_FOR_EVERYONE: Access = {
    allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.UseApplicationCommands,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.SendMessagesInThreads,
    ],
    deny: [PermissionFlagsBits.CreatePublicThreads, PermissionFlagsBits.CreatePrivateThreads],
};

const COMMANDS_FOR_BOT: Access = {
    allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageMessages,
        PermissionFlagsBits.CreatePublicThreads,
        PermissionFlagsBits.SendMessagesInThreads,
        PermissionFlagsBits.ManageThreads,
    ],
};

const INFO_FOR_EVERYONE: Access = {
    allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
    deny: [
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.CreatePublicThreads,
        PermissionFlagsBits.CreatePrivateThreads,
    ],
};

const INFO_FOR_BOT: Access = {
    allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageMessages,
    ],
};

export function findTextChannel(guild: Guild, name: string): TextChannel | undefined {
    return guild.channels.cache.find((c): c is TextChannel => c.type === ChannelType.GuildText && c.name === name);
}

async function ensureTextChannel(
    guild: Guild,
    name: string,
    reason: string,
    everyone: Access,
    bot: Access,
): Promise<TextChannel> {
    const me = guild.members.me;
    const permissionOverwrites = [
        { id: guild.roles.everyone.id, ...everyone },
        ...(me ? [{ id: me.id, ...bot }] : []),
    ];
    const existing = findTextChannel(guild, name);
    if (!existing) {
        return guild.channels.create({ name, type: ChannelType.GuildText, permissionOverwrites, reason });
    }
    await existing.edit({ permissionOverwrites });
    return existing;
}

export function ensureCommandsChannel(guild: Guild): Promise<TextChannel> {
    const { COMMANDS_CHANNEL_NAME: name } = config;
    return ensureTextChannel(guild, name, 'Match Maker commands channel', COMMANDS_FOR_EVERYONE, COMMANDS_FOR_BOT);
}

export function ensureInfoChannel(guild: Guild): Promise<TextChannel> {
    const { INFO_CHANNEL_NAME: name } = config;
    return ensureTextChannel(guild, name, 'Match Maker info channel', INFO_FOR_EVERYONE, INFO_FOR_BOT);
}

export async function replaceBotPosts(channel: TextChannel, posts: string[]): Promise<void> {
    const botId = channel.guild.members.me?.id;
    const recent = await channel.messages.fetch({ limit: 50 }).catch(() => null);
    const mine = [...(recent?.values() ?? [])]
        .filter((m) => m.author.id === botId)
        .sort((a, b) => a.createdTimestamp - b.createdTimestamp);

    for (const [i, post] of posts.entries()) {
        const existing = mine[i];
        if (existing) await existing.edit(post);
        else await channel.send(post);
    }
    for (const stale of mine.slice(posts.length)) {
        await stale.delete().catch(() => undefined);
    }
}
