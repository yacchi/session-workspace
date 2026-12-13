import { hasExactKeys, keysOf } from "../domain/exact-keys";
import {
  createProviderDiagnosticEvent,
  type ProviderDiagnosticsSink,
} from "../domain/provider-diagnostics";
import {
  expirePendingTransition,
  isTerminalTransitionState,
  migratedPendingTransition,
  validatePendingTransition,
  type PendingTransition,
} from "../domain/transition";
import type { LocalOnlyArea } from "./storage-areas";

const STORAGE_KEY = "transitions.pending";

interface StoredPendingTransitions {
  schemaVersion: 1;
  items: PendingTransition[];
}

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const STORED_TRANSITIONS_KEYS = keysOf<StoredPendingTransitions>({
  schemaVersion: "required",
  items: "required",
});
const MAX_STORED_TRANSITIONS = 20;
const validateRoot = (value: unknown): value is StoredPendingTransitions =>
  plain(value) &&
  hasExactKeys(value, STORED_TRANSITIONS_KEYS) &&
  value.schemaVersion === 1 &&
  Array.isArray(value.items) &&
  value.items.length <= MAX_STORED_TRANSITIONS &&
  value.items.every(validatePendingTransition) &&
  new Set(value.items.map((item) => item.transitionId)).size ===
    value.items.length;

const jsonClone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

type PendingTransitionDropReason =
  | "not-a-record"
  | "unreadable"
  | "duplicate-id"
  | "over-capacity";

interface MigratedTransitions {
  items: PendingTransition[];
  dropped: PendingTransitionDropReason[];
}

const salvage = (items: ReadonlyArray<unknown>): MigratedTransitions => {
  const kept: PendingTransition[] = [];
  const dropped: PendingTransitionDropReason[] = [];
  const ids = new Set<string>();
  for (const item of items) {
    const drop = (reason: PendingTransitionDropReason): void => {
      dropped.push(reason);
    };
    const migrated = migratedPendingTransition(item);
    if (!plain(item)) drop("not-a-record");
    else if (migrated === null) drop("unreadable");
    else if (ids.has(migrated.transitionId)) drop("duplicate-id");
    else if (kept.length >= MAX_STORED_TRANSITIONS) drop("over-capacity");
    else {
      ids.add(migrated.transitionId);
      kept.push(migrated);
    }
  }
  return { items: kept, dropped };
};

const migrate = (value: unknown): MigratedTransitions | null => {
  if (!plain(value) || !hasExactKeys(value, STORED_TRANSITIONS_KEYS))
    return null;
  if (value.schemaVersion !== 1 || !Array.isArray(value.items)) return null;
  return salvage(value.items);
};

export interface PendingTransitionRepository {
  readAll(now?: number): Promise<PendingTransition[]>;
  save(transition: PendingTransition, now?: number): Promise<void>;
  remove(transitionId: string): Promise<void>;
}

export class ChromeStoragePendingTransitionRepository
  implements PendingTransitionRepository
{
  private queue: Promise<void> = Promise.resolve();
  constructor(
    private readonly area: LocalOnlyArea = chrome.storage.local,
    private readonly diagnostics?: ProviderDiagnosticsSink,
  ) {}

  async readAll(now = Date.now()): Promise<PendingTransition[]> {
    return this.enqueue(async () => {
      try {
        const result = await this.area.get(STORAGE_KEY);
        const raw = result[STORAGE_KEY];
        if (raw === undefined) return [];
        const migrated = migrate(jsonClone(raw));
        if (!migrated) return [];
        this.reportDropped(migrated.dropped);
        const items = migrated.items
          .map((item) => expirePendingTransition(item, now))
          .filter((item) => !isTerminalTransitionState(item.state));
        if (
          JSON.stringify(items) !== JSON.stringify(migrated.items) ||
          !validateRoot(raw)
        ) {
          await this.write(items);
        }
        return items;
      } catch {
        return [];
      }
    });
  }

  private reportDropped(
    dropped: ReadonlyArray<PendingTransitionDropReason>,
  ): void {
    for (const reason of dropped)
      void this.diagnostics
        ?.append(
          createProviderDiagnosticEvent({
            at: Date.now(),
            providerId: "transitions",
            area: "storage",
            level: "error",
            code: "PENDING_TRANSITION_DROPPED",
            detail: { code: reason },
          }),
        )
        .catch(() => undefined);
  }

  async save(transition: PendingTransition, now = Date.now()): Promise<void> {
    await this.enqueue(async () => {
      const current = this.readable(
        (await this.area.get(STORAGE_KEY))[STORAGE_KEY],
        now,
      );
      const candidate = expirePendingTransition(transition, now);
      const items = current.filter(
        (item) => item.transitionId !== candidate.transitionId,
      );
      if (!isTerminalTransitionState(candidate.state)) items.push(candidate);
      await this.write(items);
    });
  }

  async remove(transitionId: string): Promise<void> {
    await this.enqueue(async () => {
      const current = this.readable(
        (await this.area.get(STORAGE_KEY))[STORAGE_KEY],
        Date.now(),
      );
      await this.write(
        current.filter((item) => item.transitionId !== transitionId),
      );
    });
  }

  private readable(raw: unknown, now: number): PendingTransition[] {
    if (raw === undefined) return [];
    const migrated = migrate(jsonClone(raw));
    if (!migrated) return [];
    return migrated.items
      .map((item) => expirePendingTransition(item, now))
      .filter((item) => !isTerminalTransitionState(item.state));
  }

  private async write(items: PendingTransition[]): Promise<void> {
    const root = jsonClone({ schemaVersion: 1 as const, items });
    if (!validateRoot(root)) throw new Error("TRANSITION_STORAGE_INVALID");
    await this.area.set({ [STORAGE_KEY]: root });
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const queued = this.queue.then(operation, operation);
    this.queue = queued.then(
      () => undefined,
      () => undefined,
    );
    return queued;
  }
}
