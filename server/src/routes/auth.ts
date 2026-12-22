import { Router } from 'express';
import { requireWriter } from '../middleware/auth';
import { writesProtected } from '../config/env';
import { Server } from '../models/Server';
import { asyncHandler } from '../middleware/errors';

export const authRouter = Router();

authRouter.get(
  '/me',
  requireWriter,
  asyncHandler(async (req, res) => {
    //requireWriter has already filled this in
    const id = req.auth ?? null;
    let guildName: string | undefined;
    if (id?.guildId) {
      const server = await Server.findOne({ guildId: id.guildId }).lean().exec();
      guildName = server?.guildName;
    }
    res.json({ actor: req.actor, writesProtected, guildId: id?.guildId ?? null, guildName });
  }),
);

export default authRouter;
