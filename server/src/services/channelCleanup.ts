import { BotCommand } from '../models/BotCommand';
import type { MatchDoc } from '../models/Match';
import type { Actor } from '../middleware/auth';

//The bot has no HTTP endpoint, so it learns about website changes from its command queue
export async function enqueueCleanup(match: MatchDoc, actor: Actor | undefined): Promise<void> {
  if (!match.guildId || actor === 'bot') return;
  await BotCommand.create({
    guildId: match.guildId,
    action: 'cleanup',
    match: match._id,
    matchLabel: match.name ?? `#${match._id.toString().slice(-4)}`,
    status: 'queued',
  }).catch(() => undefined);
}
