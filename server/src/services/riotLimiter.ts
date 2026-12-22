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
      const inWindow = this.times.filter((t) => now - t < this.windowMs);
      const inSecond = inWindow.filter((t) => now - t < 1000);
      this.times = inWindow;

      if (inSecond.length < this.perSecond && inWindow.length < this.perWindow) {
        //No await before the push, or two callers could take the same place
        this.times.push(now);
        return;
      }

      const waits: number[] = [];
      const [oldestInSecond] = inSecond;
      if (oldestInSecond !== undefined && inSecond.length >= this.perSecond) {
        waits.push(1000 - (now - oldestInSecond));
      }
      const [oldestInWindow] = inWindow;
      if (oldestInWindow !== undefined && inWindow.length >= this.perWindow) {
        waits.push(this.windowMs - (now - oldestInWindow));
      }
      await sleep(Math.max(20, Math.min(...waits)));
    }
  }
}

export const riotLimiter = new SlidingWindowLimiter(MAX_PER_SECOND, MAX_PER_WINDOW, WINDOW_MS);
