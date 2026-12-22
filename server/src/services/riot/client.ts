import axios, { AxiosError } from 'axios';
import { env, riotEnabled } from '../../config/env';
import { riotLimiter } from '../riotLimiter';

const MAX_RETRIES = 3;
const DEFAULT_RETRY_SECONDS = 2;

//Riot serves accounts and matches from the region, summoners and ranks from the platform
const HOST = { region: env.RIOT_REGION, platform: env.RIOT_PLATFORM };

export class RiotError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

export function assertEnabled(): void {
  if (!riotEnabled) {
    throw new RiotError('Player search is disabled. No Riot API key configured.', 503);
  }
}

function retryDelayMs(err: unknown): number | null {
  if (!(err instanceof AxiosError) || err.response?.status !== 429) return null;
  const seconds = Number(err.response.headers['retry-after']);
  return (Number.isFinite(seconds) && seconds > 0 ? seconds : DEFAULT_RETRY_SECONDS) * 1000;
}

export async function riotGet<T>(
  host: keyof typeof HOST,
  path: string,
  params?: Record<string, string | number>,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    await riotLimiter.acquire();
    try {
      const { data } = await axios.get<T>(path, {
        baseURL: `https://${HOST[host]}.api.riotgames.com`,
        headers: { 'X-Riot-Token': env.RIOT_API_KEY },
        timeout: 8000,
        params,
      });
      return data;
    } catch (err) {
      const delay = retryDelayMs(err);
      if (delay === null || attempt >= MAX_RETRIES) throw err;
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}

export function toRiotError(err: unknown, context: string): RiotError {
  if (!(err instanceof AxiosError)) return new RiotError(`${context}: unexpected error.`);
  const status = err.response?.status ?? 502;
  if (status === 401 || status === 403) return new RiotError('Riot API key is missing, invalid, or expired.');
  if (status === 404) return new RiotError(`${context}: not found.`, 404);
  if (status === 429) return new RiotError('Riot API rate limit reached. Try again shortly.', 429);
  return new RiotError(`${context}: Riot API error (${status}).`);
}
