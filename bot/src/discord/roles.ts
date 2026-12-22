import {
    PermissionFlagsBits,
    type ColorResolvable,
    type Guild,
    type GuildMember,
    type Role,
} from 'discord.js';
import { config } from '../config';

const TIER_DISPLAY: Record<string, string> = {
    IRON: 'Iron',
    BRONZE: 'Bronze',
    SILVER: 'Silver',
    GOLD: 'Gold',
    PLATINUM: 'Platinum',
    EMERALD: 'Emerald',
    DIAMOND: 'Diamond',
    MASTER: 'Master',
    GRANDMASTER: 'Grandmaster',
    CHALLENGER: 'Challenger',
};

const TIER_COLOR: Record<string, number> = {
    IRON: 0x817d7d,
    BRONZE: 0xa9613b,
    SILVER: 0xa8b4bd,
    GOLD: 0xe6b800,
    PLATINUM: 0x4ec0b5,
    EMERALD: 0x2ecc71,
    DIAMOND: 0x6f9bee,
    MASTER: 0xb45edd,
    GRANDMASTER: 0xe04343,
    CHALLENGER: 0xf4d35e,
};

const ALL_TIER_ROLE_NAMES = new Set(Object.values(TIER_DISPLAY));

async function ensureRole(
    guild: Guild,
    name: string,
    opts: { color?: ColorResolvable; permissions?: bigint[]; hoist?: boolean; mentionable?: boolean } = {},
): Promise<Role> {
    const existing = guild.roles.cache.find((r) => r.name === name);
    if (existing) {
        if (opts.mentionable && !existing.mentionable) {
            await existing.setMentionable(true, 'Match Maker: role must be mentionable').catch(() => undefined);
        }
        return existing;
    }
    return guild.roles.create({
        name,
        colors: opts.color !== undefined ? { primaryColor: opts.color } : undefined,
        permissions: opts.permissions ?? [],
        hoist: opts.hoist ?? false,
        mentionable: opts.mentionable ?? false,
        reason: 'LoL Match Maker',
    });
}

export async function ensureLinkedRole(guild: Guild): Promise<Role> {
    const role = await ensureRole(guild, config.LINKED_ROLE_NAME, {
        permissions: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect],
    });
    //A Linked role made by hand may lack these, and its members would see no channels
    if (!role.permissions.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect])) {
        await role.setPermissions(
            role.permissions.bitfield | PermissionFlagsBits.ViewChannel | PermissionFlagsBits.Connect,
            'Match Maker: access role needs View Channels + Connect',
        );
    }
    return role;
}

//Grants no Discord permissions: the bot only looks for the role itself
export function ensureAdminRole(guild: Guild): Promise<Role> {
    return ensureRole(guild, config.ADMIN_ROLE_NAME, { color: 0xd4af37, hoist: false, mentionable: true });
}

export async function ensureAllRoles(guild: Guild): Promise<void> {
    await ensureAdminRole(guild);
    await ensureLinkedRole(guild);
    for (const [tier, name] of Object.entries(TIER_DISPLAY)) {
        await ensureRole(guild, name, { color: TIER_COLOR[tier], hoist: false });
    }
}

export async function syncMemberRoles(
    guild: Guild,
    member: GuildMember,
    tier: string | null,
): Promise<string> {
    const linked = await ensureLinkedRole(guild);
    const targetName = tier ? (TIER_DISPLAY[tier] ?? null) : null;

    const desired = new Set(
        member.roles.cache
            .filter((r) => !(ALL_TIER_ROLE_NAMES.has(r.name) && r.name !== targetName))
            .keys(),
    );
    desired.add(linked.id);
    if (targetName && tier) {
        const role = await ensureRole(guild, targetName, { color: TIER_COLOR[tier], hoist: false });
        desired.add(role.id);
    }

    const changed = desired.size !== member.roles.cache.size ||
        [...desired].some((id) => !member.roles.cache.has(id));

    if (changed) await member.roles.set([...desired], 'Match Maker rank sync');

    return targetName ?? 'Unranked';
}

export async function clearMemberRoles(guild: Guild, member: GuildMember): Promise<void> {
    const names = new Set([config.LINKED_ROLE_NAME, ...Object.values(TIER_DISPLAY)]);
    const toRemove = member.roles.cache.filter((r) => names.has(r.name)).map((r) => r.id);
    if (toRemove.length) await member.roles.remove(toRemove, 'Match Maker unlink');
}
