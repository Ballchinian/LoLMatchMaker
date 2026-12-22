import { Schema, model, type Model, type HydratedDocument, Types } from 'mongoose';

//'cleanup' is queued by the server, never by a button
export type BotCommandAction = 'setup' | 'split' | 'join' | 'cancel' | 'confirm' | 'delete' | 'cleanup';
export type BotCommandStatus = 'queued' | 'running' | 'done' | 'error';

//The bot has no public HTTP endpoint, so it polls this queue for what admins click
export interface BotCommandAttrs {
  //null only in unscoped local dev
  guildId: string | null;
  action: BotCommandAction;
  match: Types.ObjectId;
  //Copied, because the match may be deleted first
  matchLabel: string;
  //confirm only
  winner?: 'A' | 'B';
  status: BotCommandStatus;
  //Set once done or error
  result?: string;
}

type BotCommandModel = Model<BotCommandAttrs>;
export type BotCommandDoc = HydratedDocument<BotCommandAttrs>;

const botCommandSchema = new Schema<BotCommandAttrs, BotCommandModel>(
  {
    guildId: { type: String, default: null, index: true },
    action: { type: String, enum: ['setup', 'split', 'join', 'cancel', 'confirm', 'delete', 'cleanup'], required: true },
    match: { type: Schema.Types.ObjectId, ref: 'Match', required: true },
    matchLabel: { type: String, required: true },
    winner: { type: String, enum: ['A', 'B'] },
    status: { type: String, enum: ['queued', 'running', 'done', 'error'], required: true, default: 'queued', index: true },
    result: { type: String },
  },
  { timestamps: true },
);

botCommandSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });

export const BotCommand: BotCommandModel =
  (globalThis as any).__BotCommandModel ?? model<BotCommandAttrs, BotCommandModel>('BotCommand', botCommandSchema);

(globalThis as any).__BotCommandModel = BotCommand;
