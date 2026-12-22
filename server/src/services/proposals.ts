import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Match } from '../models/Match';
import type { PlayerDoc } from '../models/Player';
import { ApiError } from '../middleware/errors';

const MAX_PENDING = 50;

export function newProposalToken(): string {
  return randomBytes(24).toString('hex');
}

export function ownsProposal(token: string, expected: string): boolean {
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  return expected !== '' && a.length === b.length && timingSafeEqual(a, b);
}

async function assertQueueHasRoom(guildId: string | null): Promise<void> {
  const pendingCount = await Match.countDocuments({ status: 'pending', guildId }).exec();
  if (pendingCount >= MAX_PENDING) {
    throw new ApiError(429, 'Too many matches are awaiting review. Please try again later.');
  }
}

async function assertNoOpenProposal(proposer: PlayerDoc, guildId: string | null): Promise<void> {
  const open = await Match.findOne({
    guildId,
    status: { $in: ['pending', 'inProgress'] },
    proposedByPlayer: proposer._id,
  })
    .select('name')
    .lean()
    .exec();
  if (open) {
    throw new ApiError(
      409,
      `You already have an open proposal (${open.name ?? 'unnamed'}). Delete it before proposing another match.`,
    );
  }
}

export async function resolveProposer(
  proposerId: string | undefined,
  roster: Map<string, PlayerDoc>,
  guildId: string | null,
): Promise<PlayerDoc> {
  await assertQueueHasRoom(guildId);
  const proposer = proposerId ? roster.get(proposerId) : undefined;
  if (!proposer) {
    throw new ApiError(400, 'Pick which of the match\'s players you are before proposing.');
  }
  await assertNoOpenProposal(proposer, guildId);
  return proposer;
}
