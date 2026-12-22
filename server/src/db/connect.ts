import mongoose from 'mongoose';
import { env } from '../config/env';
import { Player } from '../models/Player';
import { Server } from '../models/Server';
import { BotCommand } from '../models/BotCommand';
import { Match } from '../models/Match';

let connected = false;

//syncIndexes also drops indexes the schemas no longer declare; a failure here must not stop the boot
async function migrateIndexes(): Promise<void> {
  for (const [name, model] of [
    ['player', Player],
    ['server', Server],
    ['botCommand', BotCommand],
    ['match', Match],
  ] as const) {
    try {
      const dropped = await model.syncIndexes();
      if (dropped.length > 0) console.log(`[db] synced ${name} indexes (dropped: ${dropped.join(', ')})`);
    } catch (err) {
      console.warn(`[db] ${name} index sync skipped:`, (err as Error).message);
    }
  }
}

export async function connectDB(): Promise<void> {
  if (connected) return;
  mongoose.set('strictQuery', true);
  //Without a connection, queries fail at once instead of hanging for 10 seconds
  mongoose.set('bufferCommands', false);
  await mongoose.connect(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 8000,
  });
  connected = true;
  const { name, host } = mongoose.connection;
  console.log(`[db] connected to "${name}" @ ${host}`);
  void migrateIndexes();

  mongoose.connection.on('error', (err) => {
    console.error('[db] connection error:', err.message);
  });
  mongoose.connection.on('disconnected', () => {
    connected = false;
    console.warn('[db] disconnected');
  });
}

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}
