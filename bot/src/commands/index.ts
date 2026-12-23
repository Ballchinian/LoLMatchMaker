import type { Command } from './types.js';
import { link } from './link.js';
import { unlink } from './unlink.js';
import { match } from './match.js';
import { setup } from './setup.js';
import { syncroles } from './syncroles.js';
import { update } from './update.js';

export const commands: Command[] = [link, unlink, match, setup, syncroles, update];
export const commandMap = new Map(commands.map((c) => [c.data.name, c]));
