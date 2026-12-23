import { BotCommand, type BotCommandAction } from '../models/BotCommand';
import type { MatchDoc } from '../models/Match';
import type { Actor } from '../middleware/auth';

//The bot has no HTTP endpoint, so it learns about website changes from its command queue
async function enqueue(action: BotCommandAction, match: MatchDoc, actor: Actor | undefined): Promise<void> {
  if (!match.guildId || actor === 'bot') return;
  await BotCommand.create({
    guildId: match.guildId,
    action,
    match: match._id,
    matchLabel: match.name ?? `#${match._id.toString().slice(-4)}`,
    status: 'queued',
  }).catch(() => undefined);
}

export function enqueueCleanup(match: MatchDoc, actor: Actor | undefined): Promise<void> {
  return enqueue('cleanup', match, actor);
}

export function enqueueRoleSync(match: MatchDoc, actor: Actor | undefined): Promise<void> {
  return enqueue('syncroles', match, actor);
}
