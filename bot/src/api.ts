import { config } from './config.js';

async function req<T>(
    guildId: string,
    path: string,
    init?: RequestInit & { timeoutMs?: number },
): Promise<T> {
    const { timeoutMs = 15_000, ...rest } = init ?? {};
    const res = await fetch(`${config.API_BASE_URL}${path}`, {
        ...rest,
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.BOT_TOKEN}`,
            //Left out when a call covers every server
            ...(guildId ? { 'X-Guild-Id': guildId } : {}),
            ...(rest.headers ?? {}),
        },
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) {
        throw new Error(data?.error || `API ${res.status} ${res.statusText}`);
    }
    return data as T;
}

export interface ApiPlayer {
    id: string;
    displayName: string;
    mmr: number;
    seedMMR: number;
    rd: number;
    wins: number;
    losses: number;
    gamesPlayed: number;
    champPool: ChampPool;
    discordUserId?: string;
    rank: { tier: string; label: string };
}

export interface ApiRosterEntry {
    player: string;
    displayName: string;
    mmrAtCreate: number;
}

export interface ApiMatch {
    _id: string;
    status: 'pending' | 'inProgress' | 'confirmed' | 'reversed';
    name?: string;
    teamA: ApiRosterEntry[];
    teamB: ApiRosterEntry[];
    winner: 'A' | 'B' | null;
    proposedWinner?: 'A' | 'B' | null;
    reportedBy?: string;
    //null unless a linked player proposed the match
    proposedByDiscordId?: string | null;
    //Set while inProgress; the match expires about 2 hours later
    startedAt?: string | null;
    createdAt: string;
}

export const apiGetPlayers = (guildId: string, timeoutMs?: number) =>
    req<{ players: ApiPlayer[] }>(guildId, '/players', { timeoutMs }).then((r) => r.players);

export const apiGetMatches = (guildId: string, timeoutMs?: number) =>
    req<{ matches: ApiMatch[] }>(guildId, '/matches', { timeoutMs }).then((r) => r.matches);

export const apiStartMatch = (guildId: string, id: string) =>
    req<{ match: ApiMatch }>(guildId, `/matches/${id}/start`, { method: 'POST' }).then((r) => r.match);

export const apiStopMatch = (guildId: string, id: string) =>
    req<{ match: ApiMatch }>(guildId, `/matches/${id}/stop`, { method: 'POST' }).then((r) => r.match);

export const apiConfirmMatch = (guildId: string, id: string, winner: 'A' | 'B') =>
    req<{ players: ApiPlayer[] }>(guildId, `/matches/${id}/confirm`, {
    method: 'POST',
    body: JSON.stringify({ winner }),
  }).then((r) => r.players);

export const apiDeleteMatch = (guildId: string, id: string) =>
    req<{ ok: boolean }>(guildId, `/matches/${id}`, { method: 'DELETE' });

//Slow, because the server makes several Riot calls; null means it could not tell
export const apiDetectWinner = (guildId: string, id: string) =>
    req<{ detected: { winner: 'A' | 'B'; gameId: string } | null }>(guildId, `/matches/${id}/detected-winner`, {
    timeoutMs: 30_000,
  }).then((r) => r.detected);

//addedBy: Discord id of whoever ran /link
export const apiInjectRiotPlayer = (guildId: string, gameName: string, tagLine: string, addedBy?: string) =>
    req<{ player: ApiPlayer }>(guildId, '/players', {
        method: 'POST',
        body: JSON.stringify({ source: 'riot', gameName, tagLine, addedBy }),
    }).then((r) => r.player);

export const apiDeletePlayer = (guildId: string, playerId: string) =>
    req<{ ok: boolean }>(guildId, `/players/${playerId}`, { method: 'DELETE' });

export const apiLinkDiscord = (guildId: string, playerId: string, discordUserId: string | null) =>
    req<{ player: ApiPlayer }>(guildId, `/players/${playerId}/discord`, {
    method: 'PATCH',
    body: JSON.stringify({ discordUserId }),
  }).then((r) => r.player);

export type ChampPool = 'one-trick' | 'two-trick' | 'diverse';

export const apiUpdateRoles = (
    guildId: string,
    playerId: string,
    input: { champPool: ChampPool },
) =>
    req<{ player: ApiPlayer }>(guildId, `/players/${playerId}/roles`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  }).then((r) => r.player);

export const apiRegisterServer = (
    guildId: string,
    input: { guildName: string; ownerId: string; invokerId: string; password?: string; rotateKey?: boolean },
) =>
    req<{ serverKey: string; created: boolean; rotatedKey?: boolean }>(guildId, '/servers/register', {
    method: 'POST',
    body: JSON.stringify({ guildId, ...input }),
  });

export const apiPurgeServer = (guildId: string) =>
    req<{ ok: boolean }>(guildId, `/servers/${guildId}`, { method: 'DELETE' });

export interface ApiBotCommand {
    _id: string;
    guildId: string | null;
    action: 'setup' | 'split' | 'join' | 'cancel' | 'confirm' | 'delete' | 'cleanup' | 'syncroles';
    match: string;
    matchLabel: string;
    winner?: 'A' | 'B';
    status: 'queued' | 'running' | 'done' | 'error';
    result?: string;
    createdAt: string;
}

export const apiClaimNextBotCommand = () =>
    req<{ command: ApiBotCommand | null }>('', '/bot-commands/claim-next', {
        method: 'POST',
        timeoutMs: 8_000,
    }).then((r) => r.command);

export const apiCompleteBotCommand = (guildId: string, id: string, ok: boolean, result: string) =>
    req<{ command: ApiBotCommand }>(guildId, `/bot-commands/${id}/complete`, {
        method: 'POST',
        body: JSON.stringify({ ok, result: result.slice(0, 2000) }),
    });
