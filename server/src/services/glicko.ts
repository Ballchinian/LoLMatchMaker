//RD is how unsure the system is about a rating: the higher it is, the further one game moves the player

const Q = Math.LN10 / 400; //Glicko's q: turns rating gaps into log-odds

//Above 0, so ratings never settle completely
export const RD_FLOOR = 75;

export const RD_CEILING = 300;

//Has a Riot rank but no ranked games this season
export const SEED_RD_MAX = 250;

//Has no rank at all, such as a manual entry
export const SEED_RD_UNRANKED = 300;

export const SEED_RANKED_GAMES_CAP = 200;

//Gives RD 175 at 30 ranked games and 89 at 200: only inhouse games reach the floor
const SEED_INFO_PER_RANKED_GAME = 5.55e-7;

//q² · E(1 - E) for an even game
const INFO_PER_INHOUSE_GAME = Q * Q * 0.25;

//RD² gains the square of this for each idle month after the first
const IDLE_RD_PER_MONTH = 50;
const MS_PER_MONTH = 30 * 24 * 60 * 60 * 1000;

//null means no rank data
export function seedRD(rankedGames: number | null | undefined): number {
  if (rankedGames == null) return SEED_RD_UNRANKED;
  const n = Math.min(Math.max(0, rankedGames), SEED_RANKED_GAMES_CAP);
  return Math.round(1 / Math.sqrt(1 / SEED_RD_MAX ** 2 + n * SEED_INFO_PER_RANKED_GAME));
}

//Treats each inhouse game already played as an even one
export function backfillRD(seedRankedGames: number | null | undefined, inhouseGames: number): number {
  const seed = seedRD(seedRankedGames);
  const precision = 1 / seed ** 2 + Math.max(0, inhouseGames) * INFO_PER_INHOUSE_GAME;
  return Math.max(RD_FLOOR, Math.round(1 / Math.sqrt(precision)));
}

export function inflateRD(rd: number, lastActiveAt: Date | null | undefined, now: Date = new Date()): number {
  if (!lastActiveAt) return rd;
  const idleMonths = Math.max(0, Math.floor((now.getTime() - lastActiveAt.getTime()) / MS_PER_MONTH) - 1);
  if (idleMonths === 0) return rd;
  return Math.min(RD_CEILING, Math.round(Math.sqrt(rd ** 2 + IDLE_RD_PER_MONTH ** 2 * idleMonths)));
}

export function currentRD(opts: {
  rd?: number | null;
  seedRankedGames: number | null | undefined;
  inhouseGames: number;
  lastActiveAt?: Date | null;
  now?: Date;
}): number {
  const base = opts.rd ?? backfillRD(opts.seedRankedGames, opts.inhouseGames);
  return inflateRD(base, opts.lastActiveAt, opts.now);
}

export interface GlickoPlayer {
  id: string;
  mmr: number;
  rd: number;
}

export interface GlickoResult {
  id: string;
  before: number;
  after: number;
  delta: number;
  rdBefore: number;
  rdAfter: number;
}

export interface GlickoOutcome {
  changes: GlickoResult[];
  teamAAvg: number;
  teamBAvg: number;
  expectedA: number; //0..1
}

//Glicko's g(): a rating gap counts for less against an uncertain opponent
function g(rd: number): number {
  return 1 / Math.sqrt(1 + (3 * Q * Q * rd * rd) / (Math.PI * Math.PI));
}

const MMR_FLOOR = 0;

function teamAvg(players: GlickoPlayer[], divisor: number): number {
  return players.reduce((sum, p) => sum + p.mmr, 0) / divisor;
}

//Takes each player's rating as an independent estimate
function teamRD(players: GlickoPlayer[]): number {
  if (players.length === 0) return SEED_RD_UNRANKED;
  const sumSq = players.reduce((sum, p) => sum + p.rd ** 2, 0);
  return Math.sqrt(sumSq) / players.length;
}

function updateSide(
  players: GlickoPlayer[],
  opponentAvg: number,
  ownAvg: number,
  opponentRD: number,
  score: 0 | 1,
  changes: GlickoResult[],
): number {
  const gOpp = g(opponentRD);
  const expected = 1 / (1 + Math.pow(10, (gOpp * (opponentAvg - ownAvg)) / 400));
  const info = Q * Q * gOpp * gOpp * expected * (1 - expected); //Glicko's 1/d²

  for (const p of players) {
    const denom = 1 / p.rd ** 2 + info;
    const delta = Math.round(((Q / denom) * gOpp * (score - expected)));
    const after = Math.max(MMR_FLOOR, p.mmr + delta);
    const rdAfter = Math.max(RD_FLOOR, Math.round(Math.sqrt(1 / denom)));
    changes.push({ id: p.id, before: p.mmr, after, delta: after - p.mmr, rdBefore: p.rd, rdAfter });
  }
  return expected;
}

//Dividing both by the larger team rates a short-handed team below a full one
export function applyMatchResult(
  teamA: GlickoPlayer[],
  teamB: GlickoPlayer[],
  winner: 'A' | 'B',
): GlickoOutcome {
  const divisor = Math.max(teamA.length, teamB.length, 1);
  const teamAAvg = teamAvg(teamA, divisor);
  const teamBAvg = teamAvg(teamB, divisor);

  const changes: GlickoResult[] = [];
  const expectedA = updateSide(teamA, teamBAvg, teamAAvg, teamRD(teamB), winner === 'A' ? 1 : 0, changes);
  updateSide(teamB, teamAAvg, teamBAvg, teamRD(teamA), winner === 'B' ? 1 : 0, changes);

  return { changes, teamAAvg, teamBAvg, expectedA };
}
