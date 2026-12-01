const BASE_MS = 1_000;
const MAX_MS = 5 * 60_000;

/** Exponential backoff for failed publishes: 1s, 2s, 4s ... capped at 5 minutes. */
export function backoffMs(attempts: number): number {
  return Math.min(BASE_MS * 2 ** Math.max(attempts - 1, 0), MAX_MS);
}
