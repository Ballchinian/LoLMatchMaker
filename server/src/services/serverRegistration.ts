import { z } from 'zod';
import { env } from '../config/env';
import { ApiError } from '../middleware/errors';
import { Server, type ServerDoc } from '../models/Server';
import { hashPassword, newServerKey } from './passwords';

export const registrationSchema = z.object({
  guildId: z.string().min(5).max(32),
  guildName: z.string().min(1).max(120),
  ownerId: z.string().max(32).optional(),
  invokerId: z.string().max(32).optional(),
  password: z.string().min(4).max(128).optional(),
  rotateKey: z.boolean().optional(),
});

type Registration = z.infer<typeof registrationSchema>;

//A new password or key would let whoever ran /setup take the server's website over
function assertMayChangeAccess(request: Registration, storedOwnerId?: string): void {
  if (!request.password && !request.rotateKey) return;
  const owner = storedOwnerId ?? request.ownerId;
  if (owner && request.invokerId && request.invokerId !== owner) {
    throw new ApiError(403, 'Only the server owner can set or change the website password or rotate the server key.');
  }
}

async function assertBelowServerLimit(): Promise<void> {
  if (env.MAX_SERVERS === 0) return;
  if ((await Server.countDocuments().exec()) >= env.MAX_SERVERS) {
    throw new ApiError(503, 'This bot has reached its server limit. Please try again later.');
  }
}

async function createServer({ guildId, guildName, ownerId, password }: Registration): Promise<ServerDoc> {
  if (!password) {
    throw new ApiError(400, 'A website admin password is required to register this server (owner only).');
  }
  await assertBelowServerLimit();
  return Server.create({
    guildId,
    guildName,
    ownerId,
    serverKey: newServerKey(),
    adminPasswordHash: hashPassword(password),
    tokenVersion: 0,
    lastActiveAt: new Date(),
  });
}

async function updateServer(server: ServerDoc, request: Registration): Promise<void> {
  server.guildName = request.guildName;
  if (request.ownerId) server.ownerId = request.ownerId;
  if (request.password) {
    server.adminPasswordHash = hashPassword(request.password);
    //Logs out everyone who signed in with the old password
    server.tokenVersion += 1;
  }
  if (request.rotateKey) server.serverKey = newServerKey();
  server.lastActiveAt = new Date();
  await server.save();
}

export async function registerServer(request: Registration): Promise<{ serverKey: string; created: boolean }> {
  const existing = await Server.findOne({ guildId: request.guildId }).exec();
  assertMayChangeAccess(request, existing?.ownerId);
  if (!existing) {
    const { serverKey } = await createServer(request);
    return { serverKey, created: true };
  }
  await updateServer(existing, request);
  return { serverKey: existing.serverKey, created: false };
}
