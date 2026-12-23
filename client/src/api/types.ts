//Mirrors the server's public response shapes

export const TIERS = [
    'IRON',
    'BRONZE',
    'SILVER',
    'GOLD',
    'PLATINUM',
    'EMERALD',
    'DIAMOND',
    'MASTER',
    'GRANDMASTER',
    'CHALLENGER',
] as const;
export type Tier = (typeof TIERS)[number];

export const DIVISIONS = ['IV', 'III', 'II', 'I'] as const;
export type Division = (typeof DIVISIONS)[number];

export const CHAMP_POOLS = ['one-trick', 'two-trick', 'diverse'] as const;
export type ChampPool = (typeof CHAMP_POOLS)[number];

export interface RankInfo {
    tier: Tier;
    division: Division | null;
    leaguePoints: number;
    label: string;
}

export interface RiotSnapshot {
    puuid?: string;
    gameName?: string;
    tagLine?: string;
    platform?: string;
    region?: string;
    summonerLevel?: number;
    profileIconId?: number;
    queueType?: string;
    tier?: Tier;
    division?: Division;
    leaguePoints?: number;
    wins?: number;
    losses?: number;
}

export interface RecentForm {
    games: number;
    winRate: number;
    avgKDA: number;
}

export interface Player {
    id: string;
    source: 'riot' | 'manual';
    displayName: string;
    region: string;
    seedMMR: number;
    mmr: number;
    //Rating uncertainty, 75..300
    rd: number;
    wins: number;
    losses: number;
    gamesPlayed: number;
    tags: string[];
    champPool: ChampPool;
    //-200, -75 or 0
    mmrModifier: number;
    //mmr + mmrModifier: shown and used for balancing
    effectiveMmr: number;
    discordUserId?: string;
    rank: RankInfo;
    riot?: RiotSnapshot;
    recent?: RecentForm;
    createdAt: string;
}

export interface SearchResult {
    profile: {
        puuid: string;
        gameName: string;
        tagLine: string;
        platform: string;
        region: string;
        summonerLevel?: number;
        rank: {
        queueType: string;
        tier: Tier;
        division: Division;
        leaguePoints: number;
        wins: number;
        losses: number;
        } | null;
        recent: RecentForm | null;
    };
    preview: { displayName: string; region: string; seedMMR: number };
    alreadyInjected: boolean;
}

export interface TeamSplit {
    teamA: string[];
    teamB: string[];
    avgA: number;
    avgB: number;
    avgDiff: number;
    totalA: number;
    totalB: number;
    key: string;
}

export interface BalanceResult {
    candidates: TeamSplit[];
    totalValid: number;
    exact: boolean;
}

export type Actor = 'admin' | 'bot';
export type CreatorActor = Actor | 'public';
export type MatchStatus = 'pending' | 'inProgress' | 'confirmed' | 'reversed';

export interface RosterEntry {
    player: string;
    displayName: string;
    mmrAtCreate: number;
    before?: number;
    after?: number;
    delta?: number;
    rdBefore?: number;
    rdAfter?: number;
}

export interface MatchRecord {
    _id: string;
    status: MatchStatus;
    name?: string;
    teamA: RosterEntry[];
    teamB: RosterEntry[];
    winner: 'A' | 'B' | null;
    proposedWinner?: 'A' | 'B' | null;
    reportedBy?: string;
    //Set only on visitors' proposals
    proposedByPlayer?: string | null;
    //Set while inProgress; the match expires about 2 hours later
    startedAt?: string | null;
    teamAAvg?: number;
    teamBAvg?: number;
    expectedA?: number;
    //Only on matches from before Glicko
    kFactor?: number;
    createdByActor: CreatorActor;
    confirmedByActor?: Actor;
    confirmedAt?: string;
    reversedByActor?: Actor;
    reversedAt?: string;
    createdAt: string;
}

export interface HealthInfo {
    ok: boolean;
    db: 'connected' | 'disconnected';
    riot: 'enabled' | 'disabled';
    writeProtection: 'on' | 'off';
}

export interface BotCommandRecord {
    _id: string;
    //'cleanup' and 'syncroles' are queued by the server, never by a button
    action: 'setup' | 'split' | 'join' | 'cancel' | 'confirm' | 'delete' | 'cleanup' | 'syncroles';
    match: string;
    matchLabel: string;
    winner?: 'A' | 'B';
    status: 'queued' | 'running' | 'done' | 'error';
    result?: string;
    createdAt: string;
}

export interface ResetView {
    displayName: string;
    mmr: number;
    seedMMR: number;
    rd: number;
    wins: number;
    losses: number;
    gamesPlayed: number;
    riotRank: string | null;
}

