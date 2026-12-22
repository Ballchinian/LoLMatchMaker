import { Match } from '../models/Match';
import { itemAt } from './lookup';

const ADJECTIVES = [
  'Brave', 'Swift', 'Mighty', 'Sneaky', 'Feral', 'Cosmic', 'Ancient', 'Savage',
  'Radiant', 'Cursed', 'Frozen', 'Blazing', 'Shadow', 'Golden', 'Iron', 'Crimson',
  'Mystic', 'Rabid', 'Noble', 'Vicious', 'Sacred', 'Rogue', 'Eternal', 'Wicked',
  'Stormy', 'Silent', 'Lucky', 'Grumpy', 'Sleepy', 'Chaotic', 'Epic', 'Tilted',
  'Cracked', 'Galaxy', 'Thunder', 'Venom', 'Phantom', 'Hungry', 'Spicy', 'Dizzy',
];

const NOUNS = [
  'Baron', 'Drake', 'Herald', 'Scuttle', 'Krug', 'Gromp', 'Raptor', 'Wolf',
  'Nexus', 'Minion', 'Poro', 'Yordle', 'Inhibitor', 'Turret', 'Tower', 'Ward',
  'Dragon', 'Rift', 'Cannon', 'Brush', 'Pentakill', 'Backdoor', 'Gank', 'Recall',
  'Flash', 'Smite', 'Comet', 'Lantern', 'Blade', 'Bramble', 'Sunfire', 'Tonic',
  'Cleaver', 'Wisp', 'Golem', 'Sentinel', 'Marksman', 'Juggernaut', 'Stopwatch', 'Teleport',
];

function pick<T>(arr: readonly T[]): T {
  return itemAt(arr, Math.floor(Math.random() * arr.length));
}

function randomLobbyName(): string {
  return `${pick(ADJECTIVES)} ${pick(NOUNS)}`;
}

export async function uniqueLobbyName(guildId: string | null): Promise<string> {
  const open = await Match.find({ status: { $in: ['pending', 'inProgress'] }, guildId })
    .select('name')
    .lean()
    .exec();
  const taken = new Set(open.map((m) => m.name).filter(Boolean));
  for (let i = 0; i < 25; i++) {
    const candidate = randomLobbyName();
    if (!taken.has(candidate)) return candidate;
  }
  return `${randomLobbyName()} ${Math.floor(Math.random() * 1000)}`;
}
