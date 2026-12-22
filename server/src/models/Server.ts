import { Schema, model, type Model, type HydratedDocument } from 'mongoose';

export interface ServerAttrs {
  guildId: string;
  guildName: string;
  //Only this Discord user may change the password or key
  ownerId?: string;
  //Anyone who has it can view this server's data
  serverKey: string;
  //s2$<salt hex>$<hash hex>
  adminPasswordHash: string;
  //Raised with each new password; a login token with an older version is rejected
  tokenVersion: number;
  //Last login or change; the reaper deletes servers idle for too long
  lastActiveAt: Date;
}

type ServerModel = Model<ServerAttrs>;
export type ServerDoc = HydratedDocument<ServerAttrs>;

const serverSchema = new Schema<ServerAttrs, ServerModel>(
  {
    guildId: { type: String, required: true, unique: true },
    guildName: { type: String, required: true },
    ownerId: { type: String },
    serverKey: { type: String, required: true, unique: true },
    adminPasswordHash: { type: String, required: true },
    tokenVersion: { type: Number, required: true, default: 0 },
    lastActiveAt: { type: Date, required: true, default: Date.now, index: true },
  },
  { timestamps: true },
);

export const Server: ServerModel =
  (globalThis as any).__ServerModel ?? model<ServerAttrs, ServerModel>('Server', serverSchema);

(globalThis as any).__ServerModel = Server;
