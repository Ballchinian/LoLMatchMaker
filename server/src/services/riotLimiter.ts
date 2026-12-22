//A Riot development key allows 20 requests a second and 100 every 2 minutes
const MAX_PER_SECOND = 18;
const MAX_PER_WINDOW = 90;
const WINDOW_MS = 120_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class SlidingWindowLimiter {
  //Start times in ms, oldest first
  private times: number[] = [];

  constructor(
    private readonly perSecond: number,
    private readonly perWindow: number,
    private readonly windowMs: number,
  ) {}

  async acquire(): Promise<void> {
    for (;;) {
      const now = Date.now();
      while (this.times.length > 0 && now - this.times[0]! >= this.windowMs) this.times.shift();

      const inSecond = this.times.filter((t) => now - t < 1000).length;
      const inWindow = this.times.length;

      if (inSecond < this.perSecond && inWindow < this.perWindow) {
        //No await before the push, or two callers could take the same place
        this.times.push(now);
        return;
      }

      const waits: number[] = [];
      if (inSecond >= this.perSecond) {
        const oldestInSecond = this.times.find((t) => now - t < 1000)!;
        waits.push(1000 - (now - oldestInSecond));
      }
      if (inWindow >= this.perWindow) {
        waits.push(this.windowMs - (now - this.times[0]!));
      }
      await sleep(Math.max(20, Math.min(...waits)));
    }
  }
}

export const riotLimiter = new SlidingWindowLimiter(MAX_PER_SECOND, MAX_PER_WINDOW, WINDOW_MS);
