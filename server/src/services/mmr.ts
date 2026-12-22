import { rankToMMR, type RankInput } from './rank';

//About Silver II
export const DEFAULT_SEED_MMR = 1000;

export interface RecentForm {
    games: number;
    winRate: number; //0..1
    avgKDA: number; // (kills + assists) / max(deaths, 1)
}

export interface SeedInput {
    riotRank?: RankInput | null;
    //Current season only
    seasonWins?: number | null;
    seasonLosses?: number | null;
    //Wins over everything else
    manualMMR?: number | null;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

//Each 1% above or below 50% is worth 20 MMR, up to 400; under 30 games it counts for less
export function seasonWinRateAdjustment(
    wins: number | null | undefined,
    losses: number | null | undefined,
): number {
    const w = Math.max(0, wins ?? 0);
    const l = Math.max(0, losses ?? 0);
    const games = w + l;
    if (games <= 0) return 0;

    const winRate = w / games;
    const magnitude = (winRate - 0.5) * 2000;
    const confidence = Math.min(1, (games / 30) ** 1.3);
    return clamp(Math.round(magnitude * confidence), -400, 400);
}

export const MAX_ROLES = 5;

//Bans can take away a one-trick's only champion
export const CHAMP_POOLS = ['one-trick', 'two-trick', 'diverse'] as const;
export type ChampPool = (typeof CHAMP_POOLS)[number];

export const CHAMP_POOL_MODIFIER: Record<ChampPool, number> = {
    'one-trick': -200,
    'two-trick': -75,
    diverse: 0,
};

export function versatilityModifier(champPool: string | undefined | null): number {
    const pool: ChampPool = CHAMP_POOLS.includes(champPool as ChampPool) ? (champPool as ChampPool) : 'diverse';
    return CHAMP_POOL_MODIFIER[pool];
}

//Counts ranked games only
export function classifyChampPool(championCounts: Map<string, number>, games: number): ChampPool | null {
    if (games <= 0 || championCounts.size === 0) return null;
    //Too few games to call anyone a one-trick
    if (games < 10) return 'diverse';
    const sorted = [...championCounts.values()].sort((a, b) => b - a);
    const top = sorted[0] ?? 0;
    const top2 = top + (sorted[1] ?? 0);
    if (top / games >= 0.7) return 'one-trick';
    if (top2 / games >= 0.8) return 'two-trick';
    return 'diverse';
}

//Shown to players and used for balancing; ranks and Glicko use the raw mmr
export function effectiveMMR(mmr: number, champPool: string | undefined | null): number {
    return Math.max(0, mmr + versatilityModifier(champPool));
}

export function computeSeedMMR(input: SeedInput): number {
    if (typeof input.manualMMR === 'number' && Number.isFinite(input.manualMMR)) {
        return clamp(Math.round(input.manualMMR), 0, 6000);
    }

    const base = input.riotRank ? rankToMMR(input.riotRank) : DEFAULT_SEED_MMR;
    const adjustment = seasonWinRateAdjustment(input.seasonWins, input.seasonLosses);
    return clamp(Math.round(base + adjustment), 0, 6000);
}                               
