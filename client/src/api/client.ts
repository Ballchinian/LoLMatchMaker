import axios from 'axios';
import type {
    Actor,
    BalanceResult,
    BotCommandRecord,
    ChampPool,
    HealthInfo,
    MatchRecord,
    Player,
    ResetView,
    SearchResult,
    Tier,
    Division,
} from './types';

export const TOKEN_KEY = 'lmm_token';
export const SERVER_KEY = 'lmm_server_key';
//Maps each match id to the token that can delete it
export const PROPOSALS_KEY = 'lmm_proposals';

//Left unset, /api goes through a proxy: Vite's in development, Netlify's in production
export const api = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL ?? '/api' });

api.interceptors.request.use((config) => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) config.headers.Authorization = `Bearer ${token}`;
    const serverKey = localStorage.getItem(SERVER_KEY);
    if (serverKey) config.headers['X-Server-Key'] = serverKey;
    return config;
});

function readProposals(): Record<string, string> {
    try {
        return JSON.parse(localStorage.getItem(PROPOSALS_KEY) ?? '{}') as Record<string, string>;
    } catch {
        return {};
    }
}

export function rememberProposal(matchId: string, token: string): void {
    const all = readProposals();
    all[matchId] = token;
    localStorage.setItem(PROPOSALS_KEY, JSON.stringify(all));
}

export function getProposalToken(matchId: string): string | null {
    return readProposals()[matchId] ?? null;
}

export function forgetProposal(matchId: string): void {
    const all = readProposals();
    delete all[matchId];
    localStorage.setItem(PROPOSALS_KEY, JSON.stringify(all));
}

export function apiErrorMessage(err: unknown): string {
    if (axios.isAxiosError(err)) {
        return (err.response?.data as { error?: string } | undefined)?.error ?? err.message;
    }
    return err instanceof Error ? err.message : 'Unexpected error';
}

export async function getHealth(): Promise<HealthInfo> {
    const { data } = await api.get<HealthInfo>('/health');
    return data;
}

export async function getPlayers(): Promise<Player[]> {
    const { data } = await api.get<{ players: Player[] }>('/players');
    return data.players;
}

export async function searchPlayer(gameName: string, tagLine: string): Promise<SearchResult> {
    const { data } = await api.post<SearchResult>('/players/search', { gameName, tagLine });
    return data;
}

export async function injectRiotPlayer(
    gameName: string,
    tagLine: string,
    tags?: string[],
): Promise<Player> {
    const { data } = await api.post<{ player: Player }>('/players', {
        source: 'riot',
        gameName,
        tagLine,
        tags,
    });
    return data.player;
}

export interface ManualPlayerInput {
    displayName: string;
    region?: string;
    rank?: { tier: Tier; division?: Division; leaguePoints?: number };
    mmr?: number;
    tags?: string[];
}

export async function injectManualPlayer(input: ManualPlayerInput): Promise<Player> {
    const { data } = await api.post<{ player: Player }>('/players', {
        source: 'manual',
        ...input,
    });
    return data.player;
}


export async function updatePlayerTags(id: string, tags: string[]): Promise<Player> {
    const { data } = await api.patch<{ player: Player }>(`/players/${id}/tags`, { tags });
    return data.player;
}

export async function unlinkPlayerDiscord(id: string): Promise<Player> {
    const { data } = await api.patch<{ player: Player }>(`/players/${id}/discord`, {
        discordUserId: null,
    });
    return data.player;
}

export async function updatePlayerChampPool(id: string, champPool: ChampPool): Promise<Player> {
    const { data } = await api.patch<{ player: Player }>(`/players/${id}/roles`, { champPool });
    return data.player;
}

export async function deletePlayer(id: string): Promise<void> {
    await api.delete(`/players/${id}`);
}

export async function updatePlayerMmr(
    id: string,
    input: { seedMMR?: number; mmr?: number },
): Promise<Player> {
    const { data } = await api.patch<{ player: Player }>(`/players/${id}/mmr`, input);
    return data.player;
}

export interface BalanceInput {
    playerIds: string[];
    teamSize?: number;
    constraints?: {
        sameTeam?: [string, string][];
        oppositeTeam?: [string, string][];
    };
    excludeKeys?: string[];
    maxResults?: number;
}

export async function balanceTeams(input: BalanceInput): Promise<BalanceResult> {
    const { data } = await api.post<BalanceResult>('/teams/balance', input);
    return data;
}

export async function getMatches(): Promise<MatchRecord[]> {
    const { data } = await api.get<{ matches: MatchRecord[] }>('/matches');
  return data.matches;
}

//A visitor's match is always pending and needs proposedByPlayerId; an admin's winner confirms it at once
export async function createMatch(input: {
    teamA: string[];
    teamB: string[];
    winner?: 'A' | 'B';
    proposedWinner?: 'A' | 'B';
    reportedBy?: string;
    proposedByPlayerId?: string;
}): Promise<{ match: MatchRecord; players: Player[]; proposalToken?: string }> {
    const { data } = await api.post<{ match: MatchRecord; players: Player[]; proposalToken?: string }>(
        '/matches',
        input,
    );
    if (data.proposalToken) rememberProposal(data.match._id, data.proposalToken);
    return data;
}

export async function confirmMatch(
    id: string,
    winner: 'A' | 'B',
): Promise<{ match: MatchRecord; players: Player[] }> {
    const { data } = await api.post<{ match: MatchRecord; players: Player[] }>(
        `/matches/${id}/confirm`,
        { winner },
    );
    return data;
}

//The stored token lets a visitor delete their own proposal
export async function deleteMatch(id: string): Promise<void> {
    const token = getProposalToken(id);
    await api.delete(`/matches/${id}`, {
        headers: token ? { 'X-Proposal-Token': token } : undefined,
    });
    forgetProposal(id);
}

export async function cancelMatch(id: string): Promise<MatchRecord> {
    const { data } = await api.post<{ match: MatchRecord }>(`/matches/${id}/stop`, {});
    return data.match;
}

export async function reverseMatch(
    id: string,
): Promise<{ match: MatchRecord; players: Player[] }> {
    const { data } = await api.post<{ match: MatchRecord; players: Player[] }>(`/matches/${id}/reverse`, {});
    return data;
}

export async function verifyToken(): Promise<{ actor: Actor; guildName?: string }> {
    const { data } = await api.get<{
        actor: Actor;
        writesProtected: boolean;
        guildId: string | null;
        guildName?: string;
    }>('/auth/me');
    return { actor: data.actor, guildName: data.guildName };
}

export async function serverLogin(
    serverKey: string,
    password: string,
): Promise<{ token: string; guildId: string; guildName: string }> {
    const { data } = await api.post<{ token: string; guildId: string; guildName: string }>(
        '/servers/login',
        { serverKey, password },
    );
    return data;
}

export async function lookupServer(serverKey: string): Promise<{ guildId: string; guildName: string }> {
    const { data } = await api.get<{ guildId: string; guildName: string }>('/servers/lookup', {
        params: { key: serverKey },
    });
    return data;
}

export async function resetPlayer(
    id: string,
): Promise<{ player: Player; before: ResetView; after: ResetView; refreshedFromRiot: boolean }> {
    const { data } = await api.post<{
        player: Player;
        before: ResetView;
        after: ResetView;
        refreshedFromRiot: boolean;
    }>(`/players/${id}/reset`, {}, { timeout: 60_000 });
    return data;
}

export async function enqueueBotCommand(input: {
    action: BotCommandRecord['action'];
    matchId: string;
    winner?: 'A' | 'B';
}): Promise<BotCommandRecord> {
    const { data } = await api.post<{ command: BotCommandRecord }>('/bot-commands', input);
    return data.command;
}

export async function getBotCommands(): Promise<BotCommandRecord[]> {
    const { data } = await api.get<{ commands: BotCommandRecord[] }>('/bot-commands');
    return data.commands;
}
