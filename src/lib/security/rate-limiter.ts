export class TokenBucket {
  private tokens: number;
  private lastRefill: number;

  constructor(
    private readonly capacity: number,
    private readonly refillPerMinute: number,
    now: number = Date.now()
  ) {
    this.tokens = capacity;
    this.lastRefill = now;
  }

  private refill(now: number) {
    const elapsedMin = (now - this.lastRefill) / 60_000;
    if (elapsedMin <= 0) return;
    this.tokens = Math.min(this.capacity, this.tokens + elapsedMin * this.refillPerMinute);
    this.lastRefill = now;
  }

  tryConsume(now: number = Date.now()): boolean {
    this.refill(now);
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }

  msUntilNextToken(now: number = Date.now()): number {
    this.refill(now);
    if (this.tokens >= 1) return 0;
    return Math.ceil(((1 - this.tokens) / this.refillPerMinute) * 60_000);
  }
}
