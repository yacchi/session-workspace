const DEFAULT_TTL_MS = 5 * 60 * 1000;
const DEFAULT_LIMIT = 256;

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const stable = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (plain(value))
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stable(value[key])}`)
      .join(",")}}`;
  return JSON.stringify(value);
};

type ReplayEntry<T> = {
  signature: string;
  expiresAt: number;
  result: Promise<T>;
};

export class BoundedMutationReplay {
  private readonly entries = new Map<string, ReplayEntry<unknown>>();

  constructor(
    private readonly ttlMs = DEFAULT_TTL_MS,
    private readonly limit = DEFAULT_LIMIT,
  ) {}

  run<T>(
    senderContext: string,
    request: { requestId: string; type: string; payload: unknown },
    execute: () => T | Promise<T>,
    collision: () => T,
    now = Date.now(),
  ): Promise<T> {
    for (const [key, entry] of this.entries)
      if (entry.expiresAt <= now) this.entries.delete(key);

    const key = `${senderContext}:${request.requestId}`;
    const signature = stable({
      type: request.type,
      payload: request.payload,
    });
    const existing = this.entries.get(key);
    if (existing)
      return existing.signature === signature
        ? (existing.result as Promise<T>)
        : Promise.resolve(collision());

    const result = Promise.resolve().then(execute);
    this.entries.set(key, {
      signature,
      expiresAt: now + this.ttlMs,
      result,
    });
    while (this.entries.size > this.limit) {
      const oldest = this.entries.keys().next().value as string | undefined;
      if (!oldest) break;
      this.entries.delete(oldest);
    }
    return result;
  }
}

export class BoundedExpiringSet {
  private readonly entries = new Map<string, number>();

  constructor(
    private readonly ttlMs: number,
    private readonly limit = DEFAULT_LIMIT,
  ) {}

  consume(value: string, now = Date.now()): boolean {
    for (const [key, expiresAt] of this.entries)
      if (expiresAt <= now) this.entries.delete(key);
    if (this.entries.has(value)) return false;
    this.entries.set(value, now + this.ttlMs);
    while (this.entries.size > this.limit) {
      const oldest = this.entries.keys().next().value as string | undefined;
      if (!oldest) break;
      this.entries.delete(oldest);
    }
    return true;
  }
}

export const mutationSenderContext = (
  sender: chrome.runtime.MessageSender,
): string =>
  [
    sender.id ?? "unknown-extension",
    sender.documentId ?? "no-document",
    sender.origin ?? sender.url ?? "extension-worker",
    sender.tab?.id ?? "no-tab",
  ].join(":");
