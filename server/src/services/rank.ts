import { itemAt } from './lookup';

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

//Lowest to highest
export const DIVISIONS = ['IV', 'III', 'II', 'I'] as const;
export type Division = (typeof DIVISIONS)[number];

const STANDARD_TIERS: Tier[] = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND'];
const MMR_PER_DIVISION = 100;
const MMR_PER_TIER = MMR_PER_DIVISION * DIVISIONS.length;

const TIER_BASE: Record<Tier, number> = {
  IRON: 0,
  BRONZE: 400,
  SILVER: 800,
  GOLD: 1200,
  PLATINUM: 1600,
  EMERALD: 2000,
  DIAMOND: 2400,
  MASTER: 2800,
  GRANDMASTER: 3200,
  CHALLENGER: 3600,
};

export interface RankInput {
  tier: Tier;
  division?: Division | null;
  leaguePoints?: number;
}

export interface Rank {
  tier: Tier;
  division: Division | null; //null from Master up
  leaguePoints: number; //0..99, with no ceiling from Master up
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function isApex(tier: Tier): boolean {
  return tier === 'MASTER' || tier === 'GRANDMASTER' || tier === 'CHALLENGER';
}

function divisionIndex(division: Division): number {
  return DIVISIONS.indexOf(division);
}

export function rankToMMR(input: RankInput): number {
  const base = TIER_BASE[input.tier];
  const lp = Math.max(0, input.leaguePoints ?? 0);

  if (isApex(input.tier)) {
    //Riot sets no ceiling on LP from Master up
    return Math.round(base + clamp(lp, 0, 599));
  }

  const division = input.division ?? 'IV';
  const divMMR = divisionIndex(division) * MMR_PER_DIVISION;
  return Math.round(base + divMMR + clamp(lp, 0, 99));
}

export function mmrToRank(mmr: number): Rank {
  const m = Math.max(0, Math.round(mmr));

  if (m >= TIER_BASE.CHALLENGER) {
    return { tier: 'CHALLENGER', division: null, leaguePoints: m - TIER_BASE.CHALLENGER };
  }
  if (m >= TIER_BASE.GRANDMASTER) {
    return { tier: 'GRANDMASTER', division: null, leaguePoints: m - TIER_BASE.GRANDMASTER };
  }
  if (m >= TIER_BASE.MASTER) {
    return { tier: 'MASTER', division: null, leaguePoints: m - TIER_BASE.MASTER };
  }

  const tierIdx = clamp(Math.floor(m / MMR_PER_TIER), 0, STANDARD_TIERS.length - 1);
  const tier = itemAt(STANDARD_TIERS, tierIdx);
  const withinTier = m - tierIdx * MMR_PER_TIER;
  const divBlock = clamp(Math.floor(withinTier / MMR_PER_DIVISION), 0, 3);
  const division = itemAt(DIVISIONS, divBlock);
  const leaguePoints = withinTier % MMR_PER_DIVISION;

  return { tier, division, leaguePoints };
}

//Such as "Gold II 43 LP" or "Master 312 LP"
export function formatRank(rank: Rank): string {
  const tierName = rank.tier.charAt(0) + rank.tier.slice(1).toLowerCase();
  if (rank.division === null) {
    return `${tierName} ${rank.leaguePoints} LP`;
  }
  return `${tierName} ${rank.division} ${rank.leaguePoints} LP`;
}

export function mmrToRankLabel(mmr: number): string {
  return formatRank(mmrToRank(mmr));
}
