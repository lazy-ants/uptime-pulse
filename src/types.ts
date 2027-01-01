export interface CheckOptions {
  timeoutMs: number;
  retries: number;
  /** pause before each retry; none when omitted */
  retryDelayMs?: number;
  /** a slower successful response counts as down (and is retried) */
  maxLatencyMs?: number;
  /** unlimited when omitted */
  concurrency?: number;
  headers?: Record<string, string>;
}

export type CheckStatus = "up" | "down";

export interface CheckResult {
  url: string;
  status: CheckStatus;
  httpStatus: number | null;
  latencyMs: number;
  attempts: number;
  error?: string;
}
