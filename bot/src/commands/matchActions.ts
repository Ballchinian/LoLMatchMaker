import type { Guild } from 'discord.js';
import {
    apiConfirmMatch,
    apiDeleteMatch,
    apiGetMatches,
    apiStartMatch,
    apiStopMatch,
    type ApiMatch,
    type ApiPlayer,
    type ApiRosterEntry,
} from '../api.js';
import { runCleanup, teardown, withErrors } from '../discord/matchTeardown.js';
import { ensureMatchThread } from '../discord/matchThreads.js';
import { syncMemberRoles } from '../discord/roles.js';
import { createMatchChannels, ensureCategory, findMatchChannels, moveMembers } from '../discord/voice.js';
import { matchLabel } from '../matchLabel.js';

interface Team {
    linked: string[];
    unlinked: string[];
}

interface Game {
    guild: Guild;
    match: ApiMatch;
    label: string;
    a: Team;
    b: Team;
    linked: string[];
}

export function resolve(entries: ApiRosterEntry[], byId: Map<string, ApiPlayer>): Team {
    const linked: string[] = [];
    const unlinked: string[] = [];
    for (const e of entries) {
        const p = byId.get(e.player);
        if (p?.discordUserId) linked.push(p.discordUserId);
        else unlinked.push(e.displayName);
    }
    return { linked, unlinked };
}

//A request that failed here may still have gone through on the server, such as after a timeout
async function currentStatus({ guild, match }: Game): Promise<ApiMatch['status'] | undefined> {
    const matches = await apiGetMatches(guild.id).catch((): ApiMatch[] => []);
    return matches.find((m) => m._id === match._id)?.status;
}

async function openChannels({ guild, label, a, b, linked }: Game): Promise<string> {
    const category = await ensureCategory(guild);
    const channels = await createMatchChannels(guild, category, label, linked, a.linked, b.linked);
    const movedA = await moveMembers(guild, a.linked, channels.teamAId);
    const movedB = await moveMembers(guild, b.linked, channels.teamBId);
    await ensureMatchThread(guild, label);
    const unlinked = [...a.unlinked, ...b.unlinked];
    return (
        `✔️ Created channels for ${label}. Moved ${movedA} player(s) to Team A and ${movedB} to Team B.` +
        '\nUse `/match join` to bring everyone into Game Comms, or `/match split` to resend them to their teams.' +
        '\n⏱️ In-progress games auto-expire after ~2 hours (back to proposed, channels removed).' +
        (unlinked.length
            ? `\n⚠️ Not linked (couldn't add/move): ${unlinked.join(', ')}. They should run /link.`
            : '')
    );
}

async function setup(game: Game): Promise<string> {
    const { guild, match, label } = game;
    if (match.status !== 'pending') {
        return `⚠️ ${label} is **${match.status}**. Only a proposed match can be set up.`;
    }
    const existing = findMatchChannels(guild, label).all.length;
    if (existing > 0) {
        return (
            `⚠️ This match is already set up (${existing} channel(s) for ${label}). ` +
            'Run `/match cancel` first if you want to recreate them.'
        );
    }
    //Started before any channel exists: the server refuses a player who is already in a game
    try {
        await apiStartMatch(guild.id, match._id);
    } catch (err) {
        return `❌ Couldn't start ${label}: ${(err as Error).message}`;
    }
    return openChannels(game);
}

async function split({ guild, label, a, b }: Game): Promise<string> {
    const { teamA, teamB } = findMatchChannels(guild, label);
    if (!teamA || !teamB) return '❌ Team channels not found, run `/match setup` first.';
    const movedA = await moveMembers(guild, a.linked, teamA.id);
    const movedB = await moveMembers(guild, b.linked, teamB.id);
    return `✔️ Split teams: moved ${movedA} to Team A, ${movedB} to Team B.`;
}

async function join({ guild, label, linked }: Game): Promise<string> {
    const { gameComms } = findMatchChannels(guild, label);
    if (!gameComms) return '❌ Game Comms channel not found, run `/match setup` first.';
    const moved = await moveMembers(guild, linked, gameComms.id);
    return `✔️ Moved ${moved} player(s) into Game Comms for ${label}.`;
}

async function syncRankRoles(guild: Guild, players: ApiPlayer[]): Promise<{ synced: number; failed: string[] }> {
    let synced = 0;
    const failed: string[] = [];
    for (const p of players) {
        if (!p.discordUserId) continue;
        const member = await guild.members.fetch(p.discordUserId).catch(() => null);
        if (!member) continue;
        try {
            await syncMemberRoles(guild, member, p.rank.tier);
            synced += 1;
        } catch {
            failed.push(p.displayName);
        }
    }
    return { synced, failed };
}

async function syncRoles({ guild, match, label }: Game, byId: Map<string, ApiPlayer>): Promise<string> {
    const roster = [...match.teamA, ...match.teamB].flatMap((e) => byId.get(e.player) ?? []);
    const { synced, failed } = await syncRankRoles(guild, roster);
    if (failed.length > 0) {
        return `❌ Couldn't update the rank role of ${failed.join(', ')}. The bot's role must sit above the rank roles.`;
    }
    return `✔️ Synced rank roles for ${synced} player(s) in **${label}**.`;
}

async function confirm(game: Game, winner?: 'A' | 'B'): Promise<string> {
    const { guild, match, label, linked } = game;
    if (winner !== 'A' && winner !== 'B') return '❌ No winner specified.';
    let updated: ApiPlayer[] = [];
    try {
        updated = await apiConfirmMatch(guild.id, match._id, winner);
    } catch (err) {
        const { message } = err as Error;
        if ((await currentStatus(game)) !== 'confirmed') {
            console.warn(`[confirm] ${label} in ${guild.name}: confirm failed, match not confirmed:`, message);
            return `❌ Couldn't confirm ${label}: ${message}`;
        }
        console.warn(`[confirm] ${label} in ${guild.name}: confirm call failed but the match IS confirmed; tearing down anyway:`, message);
    }
    await syncRankRoles(guild, updated);
    const { moved, deleted, errors } = await teardown(guild, linked, label);
    return withErrors(
        `✔️ Confirmed. Team ${winner} won, MMR updated (rank roles synced). Returned ${moved} player(s) to Lobby and removed ${deleted} channel(s).`,
        errors,
    );
}

async function cancel(game: Game): Promise<string> {
    const { guild, match, label, linked } = game;
    if (match.status !== 'inProgress') {
        return `⚠️ ${label} is **${match.status}**. Only an in-progress game can be cancelled (use \`/match delete\` to remove a proposal).`;
    }
    try {
        await apiStopMatch(guild.id, match._id);
    } catch (err) {
        if ((await currentStatus(game)) !== 'pending') return `❌ Couldn't cancel ${label}: ${(err as Error).message}`;
    }
    const { moved, deleted, errors } = await teardown(guild, linked, label);
    return withErrors(
        `✔️ Cancelled. Returned ${moved} player(s) to Lobby and removed ${deleted} channel(s). ` +
            'The match is back to **proposed**, so it can be set up again or deleted.',
        errors,
    );
}

async function deleteMatch({ guild, match, label, linked }: Game): Promise<string> {
    try {
        await apiDeleteMatch(guild.id, match._id);
    } catch (err) {
        return `❌ Couldn't delete ${label}: ${(err as Error).message}`;
    }
    const { moved, deleted, errors } = await teardown(guild, linked, label);
    return withErrors(
        match.status === 'inProgress'
            ? `🗑️ Deleted **${label}** mid-game. The match is voided (no MMR was applied), ${moved} player(s) returned to Lobby, ${deleted} channel(s) removed.`
            : `🗑️ Deleted the proposal **${label}**.`,
        errors,
    );
}

export async function performAction(
    guild: Guild,
    sub: string,
    match: ApiMatch,
    players: ApiPlayer[],
    winner?: 'A' | 'B',
): Promise<string> {
    const byId = new Map(players.map((p) => [p.id, p]));
    const a = resolve(match.teamA, byId);
    const b = resolve(match.teamB, byId);
    const label = matchLabel(match);
    const game: Game = { guild, match, label, a, b, linked: [...a.linked, ...b.linked] };

    switch (sub) {
        case 'setup':
            return setup(game);
        case 'split':
            return split(game);
        case 'join':
            return join(game);
        case 'confirm':
            return confirm(game, winner);
        case 'cancel':
            return cancel(game);
        case 'delete':
            return deleteMatch(game);
        case 'cleanup':
            return runCleanup(guild, label, game.linked);
        case 'syncroles':
            return syncRoles(game, byId);
        default:
            return '❌ Unknown subcommand.';
    }
}

export function actionDescription(sub: string, label: string, winner?: 'A' | 'B'): string {
    switch (sub) {
        case 'setup':
            return `start **${label}** (create channels & send players to their teams)`;
        case 'split':
            return `split **${label}** back into team channels`;
        case 'join':
            return `bring **${label}** together in Game Comms`;
        case 'confirm':
            return `confirm **Team ${winner}** won **${label}** (applies MMR!)`;
        case 'cancel':
            return `cancel **${label}** (back to proposed, everyone to Lobby, channels deleted)`;
        case 'delete':
            return `delete **${label}** entirely`;
        default:
            return `run \`${sub}\` on **${label}**`;
    }
}
