export interface BalancePlayer {
  id: string;
  mmr: number;
}

export interface PairConstraint {
  a: string;
  b: string;
}

export interface BalanceConstraints {
  sameTeam?: PairConstraint[];
  oppositeTeam?: PairConstraint[];
}

export interface BalanceOptions {
  teamSize?: number;
  constraints?: BalanceConstraints;
  excludeKeys?: string[];
  maxResults?: number;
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

type IndexPair = [number, number];

//20 players already make 92,378 splits, and each extra pair of players multiplies that by about 4
const EXACT_LIMIT = 20;

export class BalanceError extends Error {}

const round2 = (x: number) => Math.round(x * 100) / 100;

function mirrorInvariantKey(a: string[], b: string[]): string {
  const sa = [...a].sort().join(',');
  const sb = [...b].sort().join(',');
  return sa < sb ? `${sa}|${sb}` : `${sb}|${sa}`;
}

function* combinations(n: number, k: number): Generator<number[]> {
  if (k < 0 || k > n) return;
  const idx = Array.from({ length: k }, (_, i) => i);
  while (true) {
    yield idx.slice();
    let i = k - 1;
    while (i >= 0 && idx[i] === i + n - k) i--;
    const current = idx[i];
    if (current === undefined) return;
    for (let j = i; j < k; j++) idx[j] = current + 1 + (j - i);
  }
}

function firstTeamSizes(playerCount: number, teamSize?: number): number[] {
  if (playerCount < 2) {
    throw new BalanceError('Need at least 2 players to form teams.');
  }
  if (playerCount > EXACT_LIMIT) {
    throw new BalanceError(
      `Too many players (${playerCount}). Exact balancing supports up to ${EXACT_LIMIT}.`,
    );
  }
  if (teamSize == null) {
    return [...new Set([Math.floor(playerCount / 2), Math.ceil(playerCount / 2)])];
  }
  if (playerCount !== teamSize * 2) {
    throw new BalanceError(
      `teamSize=${teamSize} requires exactly ${teamSize * 2} players, got ${playerCount}.`,
    );
  }
  return [teamSize];
}

//The first player always stays on team A, so no split comes up again with its teams swapped
function* teamAssignments(playerCount: number, sizes: number[]): Generator<boolean[]> {
  for (const size of sizes) {
    for (const others of combinations(playerCount - 1, size - 1)) {
      const inA = new Array<boolean>(playerCount).fill(false);
      inA[0] = true;
      for (const i of others) inA[i + 1] = true;
      yield inA;
    }
  }
}

function selectedPairs(players: BalancePlayer[], pairs: PairConstraint[] = []): IndexPair[] {
  const indexOf = new Map(players.map((p, i) => [p.id, i]));
  return pairs.flatMap(({ a, b }): IndexPair[] => {
    const i = indexOf.get(a);
    const j = indexOf.get(b);
    return i === undefined || j === undefined || i === j ? [] : [[i, j]];
  });
}

function buildSplit(players: BalancePlayer[], inA: boolean[]): TeamSplit {
  const teamA: string[] = [];
  const teamB: string[] = [];
  let totalA = 0;
  let totalB = 0;
  players.forEach(({ id, mmr }, i) => {
    if (inA[i]) {
      teamA.push(id);
      totalA += mmr;
    } else {
      teamB.push(id);
      totalB += mmr;
    }
  });
  //Dividing by the larger team counts a missing seat as 0, so a short team is not rated as a full one
  const seats = Math.max(teamA.length, teamB.length);
  return {
    teamA,
    teamB,
    avgA: round2(totalA / seats),
    avgB: round2(totalB / seats),
    avgDiff: round2(Math.abs(totalA / seats - totalB / seats)),
    totalA,
    totalB,
    key: mirrorInvariantKey(teamA, teamB),
  };
}

function fairestFirst(x: TeamSplit, y: TeamSplit): number {
  return (
    x.avgDiff - y.avgDiff ||
    Math.abs(x.totalA - x.totalB) - Math.abs(y.totalA - y.totalB) ||
    (x.key < y.key ? -1 : 1)
  );
}

export function balanceTeams(players: BalancePlayer[], options: BalanceOptions = {}): BalanceResult {
  const sizes = firstTeamSizes(players.length, options.teamSize);
  const together = selectedPairs(players, options.constraints?.sameTeam);
  const apart = selectedPairs(players, options.constraints?.oppositeTeam);

  const splits: TeamSplit[] = [];
  for (const inA of teamAssignments(players.length, sizes)) {
    const allowed =
      together.every(([i, j]) => inA[i] === inA[j]) && apart.every(([i, j]) => inA[i] !== inA[j]);
    if (allowed) splits.push(buildSplit(players, inA));
  }
  splits.sort(fairestFirst);

  const alreadyShown = new Set(options.excludeKeys ?? []);
  return {
    candidates: splits.filter((s) => !alreadyShown.has(s.key)).slice(0, options.maxResults ?? 5),
    totalValid: splits.length,
    exact: true,
  };
}
