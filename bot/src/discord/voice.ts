import {
    ChannelType,
    OverwriteType,
    PermissionFlagsBits,
    type CategoryChannel,
    type Guild,
    type OverwriteResolvable,
    type VoiceChannel,
} from 'discord.js';
import { config } from '../config';

export async function ensureCategory(guild: Guild): Promise<CategoryChannel> {
    const existing = guild.channels.cache.find(
        (c) => c.type === ChannelType.GuildCategory && c.name === config.INHOUSE_CATEGORY,
    ) as CategoryChannel | undefined;
    if (existing) return existing;
    return guild.channels.create({ name: config.INHOUSE_CATEGORY, type: ChannelType.GuildCategory });
}

export function findLobbyChannel(guild: Guild): VoiceChannel | null {
    return (
        guild.channels.cache.find(
            (c): c is VoiceChannel => c.type === ChannelType.GuildVoice && c.name === config.LOBBY_CHANNEL_NAME,
        ) ?? null
    );
}

export async function ensureLobbyChannel(guild: Guild): Promise<VoiceChannel> {
    const existing = findLobbyChannel(guild);
    if (existing) return existing;
    const category = await ensureCategory(guild);
    //Moving members back to Lobby fails if the bot has no access to it, and its own role may not grant that
    const meId = guild.members.me?.id;
    return guild.channels.create({
        name: config.LOBBY_CHANNEL_NAME,
        type: ChannelType.GuildVoice,
        parent: category.id,
        reason: 'Match Maker lobby channel',
        permissionOverwrites: meId
            ? [
                  {
                      id: meId,
                      type: OverwriteType.Member,
                      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.MoveMembers],
                  },
              ]
            : undefined,
    });
}

function lockOverwrites(guild: Guild, allowMemberIds: string[]): OverwriteResolvable[] {
    //Discord lets member permissions override role permissions
    const overwrites: OverwriteResolvable[] = [
        {
            id: guild.roles.everyone.id,
            type: OverwriteType.Role,
            deny: [PermissionFlagsBits.Connect],
        },
        ...allowMemberIds.map((id) => ({
            id,
            type: OverwriteType.Member,
            allow: [PermissionFlagsBits.Connect, PermissionFlagsBits.ViewChannel],
        })),
    ];

    //Linked members can see every match channel but only join their own
    const linked = guild.roles.cache.find((r) => r.name === config.LINKED_ROLE_NAME);
    if (linked) {
        overwrites.push({
            id: linked.id,
            type: OverwriteType.Role,
            allow: [PermissionFlagsBits.ViewChannel],
        });
    }

    const meId = guild.members.me?.id;
    if (meId) {
        overwrites.push({
            id: meId,
            type: OverwriteType.Member,
            allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.Connect,
                PermissionFlagsBits.ManageChannels,
                PermissionFlagsBits.MoveMembers,
            ],
        });
    }
    return overwrites;
}

export interface CreatedChannels {
    categoryId: string;
    gameCommsId: string;
    teamAId: string;
    teamBId: string;
}

export async function createMatchChannels(
    guild: Guild,
    parent: CategoryChannel,
    label: string,
    allMemberIds: string[],
    teamAMemberIds: string[],
    teamBMemberIds: string[],
): Promise<CreatedChannels> {
    const gameComms = await guild.channels.create({
        name: `🎙️ ${label}: Game`,
        type: ChannelType.GuildVoice,
        parent: parent.id,
        permissionOverwrites: lockOverwrites(guild, allMemberIds),
    });
    const teamA = await guild.channels.create({
        name: `🏹 ${label}: Team A`,
        type: ChannelType.GuildVoice,
        parent: parent.id,
        permissionOverwrites: lockOverwrites(guild, teamAMemberIds),
    });
    const teamB = await guild.channels.create({
        name: `🔪 ${label}: Team B`,
        type: ChannelType.GuildVoice,
        parent: parent.id,
        permissionOverwrites: lockOverwrites(guild, teamBMemberIds),
    });
    return { categoryId: parent.id, gameCommsId: gameComms.id, teamAId: teamA.id, teamBId: teamB.id };
}

export async function moveMembers(
    guild: Guild,
    memberIds: string[],
    channelId: string,
): Promise<number> {
    let moved = 0;
    for (const id of memberIds) {
        const member = await guild.members.fetch(id).catch(() => null);
        if (!member?.voice.channelId) continue;
        try {
            await member.voice.setChannel(channelId);
            moved++;
        } catch (err) {
            console.warn(
                `[voice] couldn't move ${member.user.tag} to channel ${channelId} in ${guild.name}:`,
                err instanceof Error ? err.message : err,
            );
        }
    }
    return moved;
}

export interface DeleteResult {
    deleted: number;
    errors: string[];
}

export async function deleteChannels(guild: Guild, ids: string[]): Promise<DeleteResult> {
    let deleted = 0;
    const errors: string[] = [];
    for (const id of ids) {
        //The cache may hold a channel that has since changed or gone
        const ch = (await guild.channels.fetch(id).catch(() => null)) ?? guild.channels.cache.get(id) ?? null;
        if (!ch) continue;
        try {
            await ch.delete();
            deleted++;
        } catch (err) {
            const reason = err instanceof Error ? err.message : String(err);
            errors.push(`${ch.name}: ${reason}`);
            console.error('[voice] failed to delete channel', ch.name, err);
        }
    }
    return { deleted, errors };
}

export interface FoundChannels {
    all: VoiceChannel[];
    gameComms?: VoiceChannel;
    teamA?: VoiceChannel;
    teamB?: VoiceChannel;
}

function labelFromChannelName(name: string): string | null {
    const m = name.match(/^\S+ (.+): (Game|Team A|Team B)$/u);
    return m ? m[1]! : null;
}

export async function sweepOrphanedChannels(
    guild: Guild,
    activeLabels: Set<string>,
): Promise<number> {
    const category = guild.channels.cache.find(
        (c) => c.type === ChannelType.GuildCategory && c.name === config.INHOUSE_CATEGORY,
    );
    if (!category) return 0;

    const orphaned = [...guild.channels.cache.values()].filter((c): c is VoiceChannel => {
        if (c.type !== ChannelType.GuildVoice || c.parentId !== category.id) return false;
        const label = labelFromChannelName(c.name);
        return label !== null && !activeLabels.has(label);
    });
    if (orphaned.length === 0) return 0;
    console.log(
        `[sweep] ${guild.name}: ${orphaned.length} orphaned channel(s): ${orphaned.map((c) => c.name).join(', ')}`,
    );

    const lobby = await ensureLobbyChannel(guild).catch((err) => {
        console.warn(`[sweep] ${guild.name}: no Lobby and couldn't create one:`, err instanceof Error ? err.message : err);
        return null;
    });
    if (lobby) {
        let moved = 0;
        for (const ch of orphaned) {
        moved += await moveMembers(guild, [...ch.members.keys()], lobby.id);
        }
        if (moved > 0) console.log(`[sweep] ${guild.name}: returned ${moved} member(s) to Lobby`);
    }
    const { deleted } = await deleteChannels(
        guild,
        orphaned.map((c) => c.id),
    );
    return deleted;
}

export function findMatchChannels(guild: Guild, label: string): FoundChannels {
    const voice = guild.channels.cache.filter(
        (c): c is VoiceChannel => c.type === ChannelType.GuildVoice && c.name.includes(label),
    );
    return {
        all: [...voice.values()],
        gameComms: voice.find((c) => c.name.includes('Game')),
        teamA: voice.find((c) => c.name.includes('Team A')),
        teamB: voice.find((c) => c.name.includes('Team B')),
    };
}
