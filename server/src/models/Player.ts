import { Schema, model, type Model, type HydratedDocument } from 'mongoose';
import { mmrToRank, formatRank, type Tier, type Division } from '../services/rank';
import { CHAMP_POOLS, effectiveMMR, versatilityModifier, type ChampPool } from '../services/mmr';
import { currentRD } from '../services/glicko';

export type PlayerSource = 'riot' | 'manual';

interface RiotSnapshot {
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

interface RecentSnapshot {
  games: number;
  winRate: number;
  avgKDA: number;
}

export interface PlayerAttrs {
  source: PlayerSource;
  //null only in unscoped local dev
  guildId?: string | null;
  uniqueKey: string;
  displayName: string;
  region: string;
  riot?: RiotSnapshot;
  recent?: RecentSnapshot;
  seedMMR: number;
  mmr: number;
  //Rating uncertainty, 75..300; absent on players from before Glicko
  rd?: number;
  //Drives how much rd grows while idle
  lastMatchAt?: Date;
  wins: number;
  losses: number;
  gamesPlayed: number;
  tags: string[];
  champPool: ChampPool;
  discordUserId?: string;
  //Discord id of whoever ran /link; null when added on the website
  addedBy?: string | null;
}

export interface PlayerMethods {
  toPublic(): PublicPlayer;
  //The stored rd, grown for the time since their last match
  liveRD(now?: Date): number;
}

export interface PublicPlayer {
  id: string;
  source: PlayerSource;
  displayName: string;
  region: string;
  seedMMR: number;
  mmr: number;
  rd: number;
  wins: number;
  losses: number;
  gamesPlayed: number;
  tags: string[];
  champPool: ChampPool;
  //-200, -75 or 0
  mmrModifier: number;
  //mmr + mmrModifier: shown and used for balancing, while ranks use mmr
  effectiveMmr: number;
  discordUserId?: string;
  rank: {
    tier: Tier;
    division: Division | null;
    leaguePoints: number;
    label: string;
  };
  riot?: RiotSnapshot;
  recent?: RecentSnapshot;
  createdAt: string;
}

type PlayerModel = Model<PlayerAttrs, {}, PlayerMethods>;
export type PlayerDoc = HydratedDocument<PlayerAttrs, PlayerMethods>;

const riotSnapshotSchema = new Schema<RiotSnapshot>(
  {
    puuid: String,
    gameName: String,
    tagLine: String,
    platform: String,
    region: String,
    summonerLevel: Number,
    profileIconId: Number,
    queueType: String,
    tier: String,
    division: String,
    leaguePoints: Number,
    wins: Number,
    losses: Number,
  },
  { _id: false },
);

const recentSnapshotSchema = new Schema<RecentSnapshot>(
  {
    games: { type: Number, required: true },
    winRate: { type: Number, required: true },
    avgKDA: { type: Number, required: true },
  },
  { _id: false },
);

const playerSchema = new Schema<PlayerAttrs, PlayerModel, PlayerMethods>(
  {
    source: { type: String, enum: ['riot', 'manual'], required: true, immutable: true },

    guildId: { type: String, default: null, index: true, immutable: true },

    //Includes the guildId, so one person can join two servers
    uniqueKey: { type: String, required: true, unique: true, immutable: true },

    displayName: { type: String, required: true, trim: true, immutable: true },
    region: { type: String, required: true, immutable: true },

    riot: { type: riotSnapshotSchema, immutable: true },
    recent: { type: recentSnapshotSchema, immutable: true },

    seedMMR: { type: Number, required: true },
    mmr: { type: Number, required: true, index: true },

    rd: { type: Number, min: 0 },
    lastMatchAt: { type: Date },

    wins: { type: Number, default: 0 },
    losses: { type: Number, default: 0 },
    gamesPlayed: { type: Number, default: 0 },

    tags: { type: [String], default: [] },

    champPool: { type: String, enum: CHAMP_POOLS, default: 'diverse' },

    discordUserId: { type: String },

    addedBy: { type: String, default: null },
  },
  { timestamps: true },
);

//Partial, because players without a Discord link would otherwise clash with each other
playerSchema.index(
  { guildId: 1, discordUserId: 1 },
  { unique: true, partialFilterExpression: { discordUserId: { $type: 'string' } } },
);

playerSchema.methods.liveRD = function liveRD(this: PlayerDoc, now?: Date): number {
  const riot = this.riot;
  const hasRank = riot?.tier != null;
  const seedGames = hasRank ? (riot?.wins ?? 0) + (riot?.losses ?? 0) : null;

  return currentRD({
    rd: this.rd,
    seedRankedGames: seedGames,
    inhouseGames: this.gamesPlayed ?? 0,
    lastActiveAt: this.lastMatchAt ?? (this as unknown as { createdAt?: Date }).createdAt,
    now,
  });
};

playerSchema.methods.toPublic = function toPublic(this: PlayerDoc): PublicPlayer {
  const rank = mmrToRank(this.mmr);
  return {
    id: this._id.toString(),
    source: this.source,
    displayName: this.displayName,
    region: this.region,
    seedMMR: this.seedMMR,
    mmr: this.mmr,
    rd: this.liveRD(),
    wins: this.wins,
    losses: this.losses,
    gamesPlayed: this.gamesPlayed,
    tags: this.tags ?? [],
    champPool: this.champPool ?? 'diverse',
    mmrModifier: versatilityModifier(this.champPool),
    effectiveMmr: effectiveMMR(this.mmr, this.champPool),
    discordUserId: this.discordUserId,
    rank: {
      tier: rank.tier,
      division: rank.division,
      leaguePoints: rank.leaguePoints,
      label: formatRank(rank),
    },
    riot: this.riot ? (this.riot as RiotSnapshot) : undefined,
    recent: this.recent ? (this.recent as RecentSnapshot) : undefined,
    createdAt: (this as unknown as { createdAt: Date }).createdAt.toISOString(),
  };
};

export const Player: PlayerModel =
  (globalThis as any).__PlayerModel ?? model<PlayerAttrs, PlayerModel>('Player', playerSchema);

//A hot reload would otherwise define the model twice and throw
(globalThis as any).__PlayerModel = Player;
