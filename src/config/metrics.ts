/**
 * Lightweight in-process metrics collector for HTTP latency (p50/p95/p99),
 * error rates, DB query timing, Redis cache hit/miss counters, queue failures,
 * and order creation failures.
 */

const MAX_SAMPLES = 1000;

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return Number(
    sorted[Math.max(0, Math.min(sorted.length - 1, idx))].toFixed(2),
  );
}

class RollingLatency {
  private samples: number[] = [];

  record(ms: number): void {
    this.samples.push(ms);
    if (this.samples.length > MAX_SAMPLES) {
      this.samples.shift();
    }
  }

  snapshot() {
    const sorted = [...this.samples].sort((a, b) => a - b);
    const count = sorted.length;
    const avg =
      count === 0
        ? 0
        : Number((sorted.reduce((sum, v) => sum + v, 0) / count).toFixed(2));
    return {
      count,
      avgMs: avg,
      p50Ms: percentile(sorted, 50),
      p95Ms: percentile(sorted, 95),
      p99Ms: percentile(sorted, 99),
    };
  }

  reset(): void {
    this.samples = [];
  }
}

class MetricsRegistry {
  public requestsTotal = 0;
  public errorsTotal = 0;
  public cacheHits = 0;
  public cacheMisses = 0;
  public cacheErrors = 0;
  public queuePublished = 0;
  public queueProcessingFailures = 0;
  public orderCreationFailures = 0;
  public orderCreationSuccess = 0;
  public httpLatency = new RollingLatency();
  public dbQueryLatency = new RollingLatency();
  private startedAt = Date.now();

  recordHttpRequest(statusCode: number, durationMs: number): void {
    this.requestsTotal += 1;
    if (statusCode >= 500) {
      this.errorsTotal += 1;
    }
    this.httpLatency.record(durationMs);
  }

  recordDbQuery(durationMs: number): void {
    this.dbQueryLatency.record(durationMs);
  }

  snapshot() {
    const totalCacheLookups = this.cacheHits + this.cacheMisses;
    return {
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      http: {
        requestsTotal: this.requestsTotal,
        errorsTotal: this.errorsTotal,
        latency: this.httpLatency.snapshot(),
      },
      database: {
        queryLatency: this.dbQueryLatency.snapshot(),
      },
      redis: {
        cacheHits: this.cacheHits,
        cacheMisses: this.cacheMisses,
        cacheErrors: this.cacheErrors,
        hitRate:
          totalCacheLookups === 0
            ? 0
            : Number((this.cacheHits / totalCacheLookups).toFixed(4)),
      },
      queue: {
        publishedTotal: this.queuePublished,
        processingFailuresTotal: this.queueProcessingFailures,
      },
      orders: {
        createdTotal: this.orderCreationSuccess,
        failuresTotal: this.orderCreationFailures,
      },
    };
  }
}

export const metrics = new MetricsRegistry();
