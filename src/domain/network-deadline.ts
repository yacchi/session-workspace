export const NETWORK_DEADLINE_MS = 15_000;

export const networkDeadline = (
  ms: number = NETWORK_DEADLINE_MS,
): AbortSignal => AbortSignal.timeout(ms);
