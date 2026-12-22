import { Router } from 'express';
import { z } from 'zod';
import { BotCommand } from '../models/BotCommand';
import { Match } from '../models/Match';
import { ApiError, asyncHandler } from '../middleware/errors';
import { guildFilter, isGlobalActor, requireWriter } from '../middleware/auth';

export const botCommandsRouter = Router();

const enqueueSchema = z.object({
  action: z.enum(['setup', 'split', 'join', 'cancel', 'confirm', 'delete']),
  matchId: z.string().min(1),
  winner: z.enum(['A', 'B']).optional(),
});

botCommandsRouter.post(
  '/',
  requireWriter,
  asyncHandler(async (req, res) => {
    const body = enqueueSchema.parse(req.body);
    const guildId = req.guildId ?? null;
    if (!guildId) {
      throw new ApiError(400, 'No server scope. Connect with a server key before using the Discord tab.');
    }

    const match = await Match.findById(body.matchId).lean().exec();
    if (!match || (match.guildId ?? null) !== guildId) throw new ApiError(404, 'Match not found.');

    //A bot that is offline must not pile up old clicks
    const waiting = await BotCommand.countDocuments({ guildId, status: { $in: ['queued', 'running'] } }).exec();
    if (waiting >= 10) {
      throw new ApiError(429, 'The bot has a backlog of commands. Is it online? Try again shortly.');
    }

    const command = await BotCommand.create({
      guildId,
      action: body.action,
      match: match._id,
      matchLabel: match.name ?? `#${String(match._id).slice(-4)}`,
      winner: body.winner,
      status: 'queued',
    });
    res.status(201).json({ command });
  }),
);

botCommandsRouter.get(
  '/',
  requireWriter,
  asyncHandler(async (req, res) => {
    const commands = await BotCommand.find(guildFilter(req)).sort({ createdAt: -1 }).limit(20).lean().exec();
    res.json({ commands });
  }),
);

//Covers every server in one request, so polling costs the same however many there are
botCommandsRouter.post(
  '/claim-next',
  requireWriter,
  asyncHandler(async (req, res) => {
    if (!isGlobalActor(req)) throw new ApiError(403, 'Only the bot may claim commands.');
    const command = await BotCommand.findOneAndUpdate(
      { status: 'queued' },
      { $set: { status: 'running' } },
      { sort: { createdAt: 1 }, new: true },
    )
      .lean()
      .exec();
    res.json({ command: command ?? null });
  }),
);

//Unused: the bot calls claim-next instead
botCommandsRouter.post(
  '/claim',
  requireWriter,
  asyncHandler(async (req, res) => {
    const command = await BotCommand.findOneAndUpdate(
      { ...guildFilter(req), status: 'queued' },
      { $set: { status: 'running' } },
      { sort: { createdAt: 1 }, new: true },
    )
      .lean()
      .exec();
    res.json({ command: command ?? null });
  }),
);

const completeSchema = z.object({
  ok: z.boolean(),
  result: z.string().max(2000),
});

botCommandsRouter.post(
  '/:id/complete',
  requireWriter,
  asyncHandler(async (req, res) => {
    const { ok, result } = completeSchema.parse(req.body);
    const command = await BotCommand.findById(req.params.id).exec();
    if (!command || (command.guildId ?? null) !== (req.guildId ?? null)) {
      throw new ApiError(404, 'Command not found.');
    }
    command.status = ok ? 'done' : 'error';
    command.result = result;
    await command.save();
    res.json({ command });
  }),
);

export default botCommandsRouter;
