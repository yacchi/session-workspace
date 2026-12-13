import { hasExactKeys, keysOf } from "../domain/exact-keys";
import {
  createProviderDiagnosticEvent,
  type ProviderDiagnosticsSink,
} from "../domain/provider-diagnostics";
import {
  migratedPendingRecovery,
  migratedTabRecoveryState,
  recoveryParentsOf,
  retainTabRecovery,
  settledLifecycleAction,
  validateLifecycleAction,
  validateLifecycleOperation,
  validateRecovery,
  validateTabRecoveryState,
  type LifecycleActionRecord,
  type PendingLifecycleOperation,
  type PendingRecovery,
  type TabRecoveryState,
} from "../domain/lifecycle";
import { canonicalSnapshotJson } from "./session-snapshot-codec";
import type { LocalOnlyArea } from "./storage-areas";

const LIFECYCLE_KEY = "lifecycle.pending";
const ACTION_KEY = "lifecycle.actions";
const ACTION_LIMIT = 20;
const RECOVERY_KEY = "session.recovery";
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const LIFECYCLE_ROOT_KEYS = keysOf<{
  schemaVersion: 1;
  items: PendingLifecycleOperation[];
}>({ schemaVersion: "required", items: "required" });
const RECOVERY_ROOT_KEYS = keysOf<{
  schemaVersion: 1;
  recoveries: PendingRecovery[];
  tabs: TabRecoveryState[];
}>({ schemaVersion: "required", recoveries: "required", tabs: "required" });
const lifecycleRoot = (
  value: unknown,
): value is { schemaVersion: 1; items: PendingLifecycleOperation[] } =>
  plain(value) &&
  hasExactKeys(value, LIFECYCLE_ROOT_KEYS) &&
  value.schemaVersion === 1 &&
  Array.isArray(value.items) &&
  value.items.length <= 50 &&
  value.items.every(validateLifecycleOperation) &&
  new Set(value.items.map((item) => item.operationId)).size ===
    value.items.length;
const recoveryRoot = (
  value: unknown,
): value is {
  schemaVersion: 1;
  recoveries: PendingRecovery[];
  tabs: TabRecoveryState[];
} => {
  if (
    !plain(value) ||
    !hasExactKeys(value, RECOVERY_ROOT_KEYS) ||
    value.schemaVersion !== 1 ||
    !Array.isArray(value.recoveries) ||
    !Array.isArray(value.tabs)
  )
    return false;
  const recoveries = value.recoveries;
  const tabs = value.tabs;
  if (
    recoveries.length > 100 ||
    !recoveries.every(validateRecovery) ||
    tabs.length > 1000 ||
    !tabs.every(validateTabRecoveryState)
  )
    return false;
  const typedRecoveries = recoveries as PendingRecovery[];
  const typedTabs = tabs as TabRecoveryState[];
  const parents = recoveryParentsOf(typedRecoveries);
  const nonFinal = typedRecoveries.filter(
    (item) => item.state !== "completed" && item.state !== "failed",
  );
  return (
    new Set(typedRecoveries.map((item) => item.operationId)).size ===
      typedRecoveries.length &&
    new Set(nonFinal.map((item) => item.targetIdentitySlotKey)).size ===
      nonFinal.length &&
    new Set(typedTabs.map((item) => item.tabId)).size === typedTabs.length &&
    typedTabs.every((tab) => retainTabRecovery(tab, parents, null))
  );
};

type LifecycleRowKind = "operation" | "recovery" | "tab" | "action";
const reportDropped = (
  diagnostics: ProviderDiagnosticsSink | undefined,
  kind: LifecycleRowKind,
): void => {
  void diagnostics
    ?.append(
      createProviderDiagnosticEvent({
        at: Date.now(),
        providerId: "lifecycle",
        area: "storage",
        level: "error",
        code: "LIFECYCLE_ROW_DROPPED",
        detail: { code: kind },
      }),
    )
    .catch(() => undefined);
};

const salvageLifecycleItems = (
  items: ReadonlyArray<unknown>,
  diagnostics: ProviderDiagnosticsSink | undefined,
): PendingLifecycleOperation[] => {
  const kept: PendingLifecycleOperation[] = [];
  const ids = new Set<string>();
  for (const item of items) {
    if (
      !validateLifecycleOperation(item) ||
      ids.has(item.operationId) ||
      kept.length >= 50
    ) {
      reportDropped(diagnostics, "operation");
      continue;
    }
    ids.add(item.operationId);
    kept.push(item);
  }
  return kept;
};
const readableLifecycleItems = (
  raw: unknown,
  diagnostics: ProviderDiagnosticsSink | undefined,
): PendingLifecycleOperation[] =>
  plain(raw) && raw.schemaVersion === 1 && Array.isArray(raw.items)
    ? salvageLifecycleItems(clone(raw.items), diagnostics)
    : [];

const migrateRecoveryRoot = (
  value: unknown,
  now: number,
  diagnostics?: ProviderDiagnosticsSink,
): unknown => {
  if (!plain(value) || value.schemaVersion !== 1) return value;
  if (!Array.isArray(value.recoveries) || !Array.isArray(value.tabs))
    return value;
  const recoveries = value.recoveries.flatMap((item) => {
    const migrated = migratedPendingRecovery(item);
    if (migrated === null) {
      reportDropped(diagnostics, "recovery");
      return [];
    }
    return [migrated];
  });
  const parents = recoveryParentsOf(recoveries);
  return {
    ...value,
    recoveries,
    tabs: value.tabs
      .flatMap((item) => {
        const migrated = migratedTabRecoveryState(item);
        if (migrated === null) {
          reportDropped(diagnostics, "tab");
          return [];
        }
        return [migrated];
      })
      .filter((item) => retainTabRecovery(item, parents, now)),
  };
};
const canonicalRecoveryRoot = (
  recoveries: ReadonlyArray<PendingRecovery>,
  tabs: ReadonlyArray<TabRecoveryState>,
  now: number,
) => {
  const keptRecoveries = recoveries.filter(
    (item) => item.expiresAt > now && item.state !== "completed",
  );
  const parents = recoveryParentsOf(keptRecoveries);
  return {
    schemaVersion: 1 as const,
    recoveries: keptRecoveries,
    tabs: tabs.filter((item) => retainTabRecovery(item, parents, now)),
  };
};
const alreadyStored = (
  stored: unknown,
  root: { recoveries: ReadonlyArray<unknown>; tabs: ReadonlyArray<unknown> },
): boolean =>
  stored === undefined
    ? root.recoveries.length === 0 && root.tabs.length === 0
    : canonicalSnapshotJson(stored) === canonicalSnapshotJson(root);

export interface LifecycleRepository {
  read(now?: number): Promise<PendingLifecycleOperation[]>;
  save(operation: PendingLifecycleOperation, now?: number): Promise<void>;
}

export class ChromeStorageLifecycleRepository implements LifecycleRepository {
  private queue: Promise<void> = Promise.resolve();
  constructor(
    private readonly area: LocalOnlyArea = chrome.storage.local,
    private readonly diagnostics?: ProviderDiagnosticsSink,
  ) {}
  async read(now = Date.now()): Promise<PendingLifecycleOperation[]> {
    try {
      const raw = (await this.area.get(LIFECYCLE_KEY))[LIFECYCLE_KEY];
      if (raw === undefined) return [];
      return readableLifecycleItems(raw, this.diagnostics).filter(
        (item) =>
          item.expiresAt > now &&
          !["confirmed", "manual_fallback", "expired", "cancelled"].includes(
            item.state,
          ),
      );
    } catch {
      return [];
    }
  }
  async save(
    operation: PendingLifecycleOperation,
    now = Date.now(),
  ): Promise<void> {
    if (!validateLifecycleOperation(clone(operation)))
      throw new Error("LIFECYCLE_STORAGE_INVALID");
    const mutation = async () => {
      const raw = (await this.area.get(LIFECYCLE_KEY))[LIFECYCLE_KEY];
      const items = readableLifecycleItems(raw, this.diagnostics)
        .filter(
          (item) =>
            item.expiresAt > now &&
            !["confirmed", "manual_fallback", "expired", "cancelled"].includes(
              item.state,
            ),
        )
        .filter((item) => item.operationId !== operation.operationId);
      if (
        operation.expiresAt > now &&
        !["confirmed", "manual_fallback", "expired", "cancelled"].includes(
          operation.state,
        )
      )
        items.push(clone(operation));
      const root = { schemaVersion: 1 as const, items };
      if (!lifecycleRoot(root)) throw new Error("LIFECYCLE_STORAGE_INVALID");
      await this.area.set({ [LIFECYCLE_KEY]: clone(root) });
    };
    this.queue = this.queue.then(mutation, mutation);
    await this.queue;
  }
}

export interface RecoveryRepository {
  read(
    now?: number,
  ): Promise<{ recoveries: PendingRecovery[]; tabs: TabRecoveryState[] }>;
  write(
    value: {
      recoveries: ReadonlyArray<PendingRecovery>;
      tabs: ReadonlyArray<TabRecoveryState>;
    },
    now?: number,
  ): Promise<void>;
  mutate<T>(
    fn: (value: {
      recoveries: PendingRecovery[];
      tabs: TabRecoveryState[];
    }) => T | Promise<T>,
    now?: number,
  ): Promise<T>;
}

export class ChromeStorageRecoveryRepository implements RecoveryRepository {
  private queue: Promise<void> = Promise.resolve();
  constructor(
    private readonly area: LocalOnlyArea = chrome.storage.session,
    private readonly diagnostics?: ProviderDiagnosticsSink,
  ) {}
  async read(
    now = Date.now(),
  ): Promise<{ recoveries: PendingRecovery[]; tabs: TabRecoveryState[] }> {
    try {
      const raw = (await this.area.get(RECOVERY_KEY))[RECOVERY_KEY];
      const migrated = migrateRecoveryRoot(clone(raw), now, this.diagnostics);
      if (raw === undefined || !recoveryRoot(migrated))
        return { recoveries: [], tabs: [] };
      const recoveries = clone(migrated.recoveries).filter(
        (item) => item.expiresAt > now && item.state !== "completed",
      );
      const parents = recoveryParentsOf(recoveries);
      const tabs = clone(migrated.tabs).filter((item) =>
        retainTabRecovery(item, parents, now),
      );
      if (JSON.stringify(raw) !== JSON.stringify(migrated))
        await this.area.set({ [RECOVERY_KEY]: clone(migrated) });
      return { recoveries, tabs };
    } catch {
      return { recoveries: [], tabs: [] };
    }
  }
  async write(
    value: {
      recoveries: ReadonlyArray<PendingRecovery>;
      tabs: ReadonlyArray<TabRecoveryState>;
    },
    now = Date.now(),
  ): Promise<void> {
    const root = clone(
      canonicalRecoveryRoot(value.recoveries, value.tabs, now),
    );
    if (!recoveryRoot(root)) throw new Error("RECOVERY_STORAGE_INVALID");
    const write = async () => this.area.set({ [RECOVERY_KEY]: root });
    this.queue = this.queue.then(write, write);
    await this.queue;
  }
  async mutate<T>(
    fn: (value: {
      recoveries: PendingRecovery[];
      tabs: TabRecoveryState[];
    }) => T | Promise<T>,
    now = Date.now(),
  ): Promise<T> {
    let result!: T;
    const mutation = async () => {
      const current = await this.read(now);
      const stored = (await this.area.get(RECOVERY_KEY))[RECOVERY_KEY];
      result = await fn(current);
      const root = clone(
        canonicalRecoveryRoot(current.recoveries, current.tabs, now),
      );
      if (!recoveryRoot(root)) throw new Error("RECOVERY_STORAGE_INVALID");
      if (alreadyStored(stored, root)) return;
      await this.area.set({ [RECOVERY_KEY]: root });
    };
    this.queue = this.queue.then(mutation, mutation);
    await this.queue;
    return result;
  }
}

const salvageActions = (
  items: ReadonlyArray<unknown>,
  diagnostics: ProviderDiagnosticsSink | undefined,
): LifecycleActionRecord[] => {
  const kept: LifecycleActionRecord[] = [];
  const ids = new Set<string>();
  for (const item of items) {
    if (
      !validateLifecycleAction(item) ||
      ids.has(item.operationId) ||
      kept.length >= ACTION_LIMIT
    ) {
      reportDropped(diagnostics, "action");
      continue;
    }
    ids.add(item.operationId);
    kept.push(item);
  }
  return kept;
};
const readableActions = (
  raw: unknown,
  diagnostics: ProviderDiagnosticsSink | undefined,
): LifecycleActionRecord[] =>
  plain(raw) && raw.schemaVersion === 1 && Array.isArray(raw.items)
    ? salvageActions(clone(raw.items), diagnostics)
    : [];

export interface LifecycleActionRepository {
  read(now?: number): Promise<LifecycleActionRecord[]>;
  save(action: LifecycleActionRecord, now?: number): Promise<void>;
}

export class ChromeStorageLifecycleActionRepository
  implements LifecycleActionRepository
{
  private queue: Promise<void> = Promise.resolve();
  constructor(
    private readonly area: LocalOnlyArea = chrome.storage.local,
    private readonly diagnostics?: ProviderDiagnosticsSink,
  ) {}
  async read(now = Date.now()): Promise<LifecycleActionRecord[]> {
    try {
      const raw = (await this.area.get(ACTION_KEY))[ACTION_KEY];
      if (raw === undefined) return [];
      return readableActions(raw, this.diagnostics).filter(
        (item) => item.expiresAt > now,
      );
    } catch {
      return [];
    }
  }
  async save(action: LifecycleActionRecord, now = Date.now()): Promise<void> {
    if (!validateLifecycleAction(clone(action)))
      throw new Error("LIFECYCLE_ACTION_STORAGE_INVALID");
    const mutation = async () => {
      const raw = (await this.area.get(ACTION_KEY))[ACTION_KEY];
      const items = readableActions(raw, this.diagnostics)
        .filter((item) => item.expiresAt > now)
        .filter((item) => item.operationId !== action.operationId);
      items.push(clone(action));
      const root = {
        schemaVersion: 1 as const,
        items: items.slice(Math.max(0, items.length - ACTION_LIMIT)),
      };
      await this.area.set({ [ACTION_KEY]: clone(root) });
    };
    this.queue = this.queue.then(mutation, mutation);
    await this.queue;
  }
  settleAbandonedSignIns(now = Date.now()): Promise<void> {
    const mutation = async () => {
      try {
        const raw = (await this.area.get(ACTION_KEY))[ACTION_KEY];
        const items = readableActions(raw, this.diagnostics).filter(
          (item) => item.expiresAt > now,
        );
        let changed = 0;
        const settled = items.map((item) => {
          if (item.state !== "awaiting-sign-in") return item;
          changed += 1;
          return settledLifecycleAction(
            item,
            { state: "failed", failureCode: "ISSUE_DECLINED" },
            now,
          );
        });
        if (changed === 0) return;
        await this.area.set({
          [ACTION_KEY]: clone({ schemaVersion: 1 as const, items: settled }),
        });
      } catch {
        return;
      }
    };
    this.queue = this.queue.then(mutation, mutation);
    return this.queue;
  }
}
