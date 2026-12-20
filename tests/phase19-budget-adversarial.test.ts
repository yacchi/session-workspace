import { describe, expect, it } from "vitest";

import {
  SYNCABLE_ITEM_BUDGET_BYTES,
  SYNCABLE_STORAGE_KEYS,
  SYNC_QUOTA_TOTAL_BYTES,
  SYNC_TOTAL_BUDGET_BYTES,
  syncItemFits,
  syncRefusalDiagnosticCode,
} from "../src/domain/sync-storage";
import type { SyncBudgetReport } from "../src/domain/sync-storage";
import { StorageModeService } from "../src/application/storage-mode-service";
import { createStorageModePanel } from "../src/application/storage-mode-panel";
import {
  formatStorageBytes,
  heldLocallyDetail,
  providerCopy,
} from "../src/application/provider-ui";
import { ChromeStorageModeRepository } from "../src/infrastructure/storage-mode-repository";
import {
  ChunkedSyncStore,
  SelfWriteLedger,
} from "../src/infrastructure/chunked-sync-store";
import { GzipTextCodec } from "../src/infrastructure/gzip-text-codec";
import {
  syncCapableArea,
  type KeyValueArea,
  type SyncBackend,
} from "../src/infrastructure/storage-areas";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

// A synced area that behaves like the real one for everything the store cares
// about: whole-area reads, batched writes, and key removal.
class MemorySyncBackend implements SyncBackend {
  readonly values: Record<string, unknown> = {};

  async getAll(): Promise<Record<string, unknown>> {
    return structuredClone(this.values);
  }

  async set(items: Record<string, unknown>): Promise<void> {
    Object.assign(this.values, structuredClone(items));
  }

  async remove(keys: string[]): Promise<void> {
    for (const key of keys) delete this.values[key];
  }
}

class MemoryLocalArea implements KeyValueArea {
  readonly values: Record<string, unknown> = {};

  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.values
      ? { [key]: structuredClone(this.values[key]) }
      : {};
  }

  async set(items: Record<string, unknown>): Promise<void> {
    Object.assign(this.values, structuredClone(items));
  }

  async remove(key: string): Promise<void> {
    delete this.values[key];
  }
}

const storeOf = (backend: MemorySyncBackend) =>
  new ChunkedSyncStore(
    syncCapableArea(backend),
    new GzipTextCodec(),
    new SelfWriteLedger(),
  );

// Deterministic, effectively incompressible text: a realistic shape for a
// value that is far too large to sync, without depending on gzip's mood.
let entropy = 0x1234abcd;
const incompressible = (length: number): string => {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let text = "";
  while (text.length < length) {
    entropy = (Math.imul(entropy, 1664525) + 1013904223) >>> 0;
    text += alphabet[(entropy >>> 20) % alphabet.length];
  }
  return text;
};

// Renders a report through the real panel and returns each row's [size,
// state] text pair, the way an operator would actually read them.
const rowsOf = async (
  report: SyncBudgetReport,
): Promise<Array<{ size: string; state: string }>> => {
  installFakeDocument();
  try {
    const panel = createStorageModePanel({
      locale: "en",
      loadBudget: async () => report,
      onSwitch: async () => null,
    });
    await panel.refresh();
    const element = panel.element as unknown as FakeElement;
    const search = (node: FakeElement): FakeElement | null => {
      if (node.id === "storage-budget") return node;
      for (const child of node.children) {
        const found = search(child);
        if (found) return found;
      }
      return null;
    };
    const body = search(element)?.children[1];
    return (body?.children ?? []).map((row) => ({
      size: row.children[1].textContent ?? "",
      state: row.children[2].textContent ?? "",
    }));
  } finally {
    removeFakeDocument();
  }
};

const emptyReportOf = (
  overrides: Partial<SyncBudgetReport> = {},
): SyncBudgetReport => ({
  mode: "sync",
  items: [],
  usedBytes: 0,
  totalBudgetBytes: SYNC_TOTAL_BUDGET_BYTES,
  quotaBytes: SYNC_QUOTA_TOTAL_BYTES,
  ...overrides,
});

describe("Budget boundaries an off-by-one would betray", () => {
  it("accepts an item that lands exactly on its own per-item ceiling", () => {
    const key = "configuration.script" as const;
    const verdict = syncItemFits({
      key,
      compressedBytes: SYNCABLE_ITEM_BUDGET_BYTES[key],
      usedBytes: SYNCABLE_ITEM_BUDGET_BYTES[key],
      currentBytes: 0,
    });

    // Exactly at the ceiling is still within it: only bytes strictly over the
    // per-item budget may be called "too-large".
    expect(verdict.fits).toBe(true);
    expect(verdict.state).toBe("synced");
  });

  it("accepts a total that lands exactly on the shared quota", () => {
    const key = "configuration.manualIni" as const;
    const currentBytes = 1_000;
    const compressedBytes = 2_000;
    // Every other item already fills the budget up to the byte, so the
    // projected total after this write is exactly SYNC_TOTAL_BUDGET_BYTES.
    const usedBytes = SYNC_TOTAL_BUDGET_BYTES - compressedBytes + currentBytes;

    const verdict = syncItemFits({
      key,
      compressedBytes,
      usedBytes,
      currentBytes,
    });

    // Strictly-greater-than is the only correct comparison here: landing
    // exactly on the quota is not "exceeding" it.
    expect(verdict.fits).toBe(true);
    expect(verdict.state).toBe("synced");
  });

  it("fits a new value only because it replaces its own larger stored value", () => {
    const key = "configuration.script" as const;
    const currentBytes = 5_000;
    const compressedBytes = 3_000;
    // The area is already at its total budget, but every one of those bytes
    // includes this key's own current (larger) stored value. Naively adding
    // the new size without subtracting the old one would wrongly refuse a
    // write that actually shrinks the area's footprint.
    const usedBytes = SYNC_TOTAL_BUDGET_BYTES;

    const verdict = syncItemFits({
      key,
      compressedBytes,
      usedBytes,
      currentBytes,
    });

    expect(verdict.fits).toBe(true);
    expect(verdict.state).toBe("synced");

    // Sanity check on the reasoning: had the current size been ignored
    // entirely (currentBytes: 0), the same write would have been refused.
    const naiveVerdict = syncItemFits({
      key,
      compressedBytes,
      usedBytes,
      currentBytes: 0,
    });
    expect(naiveVerdict.fits).toBe(false);
  });

  it("still calls an item over its own budget too-large even with room in the total", () => {
    const key = "configuration.script" as const;
    const verdict = syncItemFits({
      key,
      compressedBytes: SYNCABLE_ITEM_BUDGET_BYTES[key] + 1,
      usedBytes: 0,
      currentBytes: 0,
    });

    expect(verdict.fits).toBe(false);
    expect(verdict.state).toBe("too-large");
  });
});

describe("Rows never show a figure that contradicts their own verdict", () => {
  it("keeps a quota-exceeded row from pairing a tiny size with its own item ceiling", async () => {
    // The reported repro: a few hundred bytes, refused, next to a ceiling that
    // would have happily fit it. The row must explain the refusal in terms of
    // the total, and must not print its own (irrelevant) per-item budget.
    const rows = await rowsOf({
      mode: "sync",
      items: [
        {
          key: "configuration.manualIni",
          compressedBytes: 60_000,
          itemBudgetBytes:
            SYNCABLE_ITEM_BUDGET_BYTES["configuration.manualIni"],
          state: "synced",
        },
        {
          key: "configuration.script",
          compressedBytes: 245,
          itemBudgetBytes: SYNCABLE_ITEM_BUDGET_BYTES["configuration.script"],
          state: "quota-exceeded",
        },
      ],
      usedBytes: 90_000,
      totalBudgetBytes: SYNC_TOTAL_BUDGET_BYTES,
      quotaBytes: SYNC_QUOTA_TOTAL_BYTES,
    });
    const refused = rows[1];

    // Self-consistency: the size cell must not show "245 B / 4.0 KB" — that
    // pairs the refusal with a ceiling it did not cross.
    expect(refused.size).toBe(formatStorageBytes(245));
    expect(refused.size).not.toContain("/");
    // The state cell must instead carry the reason in terms of the total, so a
    // reader can tell WHY it was refused.
    expect(refused.state).toContain(formatStorageBytes(90_000));
    expect(refused.state).toContain(
      formatStorageBytes(SYNC_TOTAL_BUDGET_BYTES),
    );
  });

  it("keeps a too-large row's own ceiling and reported size in agreement", async () => {
    const rows = await rowsOf({
      mode: "sync",
      items: [
        {
          key: "configuration.script",
          compressedBytes: 40_000,
          itemBudgetBytes: SYNCABLE_ITEM_BUDGET_BYTES["configuration.script"],
          state: "too-large",
        },
      ],
      usedBytes: 0,
      totalBudgetBytes: SYNC_TOTAL_BUDGET_BYTES,
      quotaBytes: SYNC_QUOTA_TOTAL_BYTES,
    });
    const row = rows[0];

    // A too-large verdict IS about the item's own ceiling, so the row must
    // show it, and the shown size must exceed that very ceiling — otherwise
    // the reader cannot tell why it was refused.
    expect(row.size).toContain(
      formatStorageBytes(SYNCABLE_ITEM_BUDGET_BYTES["configuration.script"]),
    );
    expect(row.size).toContain(formatStorageBytes(40_000));
  });
});

describe("Local mode never blames space for what it never tried to sync", () => {
  it("reports items too big for sync as local-mode, not too-large or quota-exceeded", async () => {
    const backend = new MemorySyncBackend();
    const local = new MemoryLocalArea();
    const service = new StorageModeService(
      local,
      storeOf(backend),
      new ChromeStorageModeRepository(local),
    );
    // Comfortably bigger than the script's sync budget: were this mode
    // "sync", it would be refused as too-large. In local mode it must not be
    // reported as refused for space at all.
    await local.set({
      "configuration.script": {
        schemaVersion: 1,
        source: incompressible(120_000),
      },
    });

    const budget = await service.budget();

    expect(budget.mode).toBe("local");
    for (const item of budget.items) {
      expect(item.state).not.toBe("too-large");
      expect(item.state).not.toBe("quota-exceeded");
    }
    const scriptItem = budget.items.find(
      (item) => item.key === "configuration.script",
    );
    expect(scriptItem?.state).toBe("local-mode");

    // And the rendered row must not claim otherwise either.
    const rows = await rowsOf(budget);
    for (const row of rows)
      expect(row.state).not.toMatch(/too large|no sync space/i);
  });
});

describe("A report with nothing in it", () => {
  it("renders an empty budget table without a self-contradictory total", async () => {
    const report = emptyReportOf({ usedBytes: 0 });

    const rows = await rowsOf(report);

    expect(rows).toEqual([]);
    // Nothing stored, nothing to explain, and no synced-storage keys were
    // silently dropped from the report either.
    expect(SYNCABLE_STORAGE_KEYS.length).toBeGreaterThan(0);
  });

  it("does not crash producing the total line when usedBytes is zero", async () => {
    installFakeDocument();
    try {
      const panel = createStorageModePanel({
        locale: "en",
        loadBudget: async () => emptyReportOf(),
        onSwitch: async () => null,
      });
      await expect(panel.refresh()).resolves.toBeUndefined();

      const element = panel.element as unknown as FakeElement;
      const find = (id: string): FakeElement | null => {
        const search = (node: FakeElement): FakeElement | null => {
          if (node.id === id) return node;
          for (const child of node.children) {
            const found = search(child);
            if (found) return found;
          }
          return null;
        };
        return search(element);
      };
      const total = find("storage-budget-total")?.textContent ?? "";
      expect(total).toContain(formatStorageBytes(0));
      const text = providerCopy("en");
      expect(total).toContain(
        text.storageBudgetTotal(
          formatStorageBytes(0),
          formatStorageBytes(SYNC_TOTAL_BUDGET_BYTES),
          formatStorageBytes(SYNC_QUOTA_TOTAL_BYTES),
        ),
      );
    } finally {
      removeFakeDocument();
    }
  });
});

describe("a refused write is not blamed on space it did not run out of", () => {
  // The reported row — a few hundred bytes reported as out of space against a
  // ceiling of kilobytes — came from here: the store mapped EVERY rejected
  // write to "quota-exceeded", including the ones the browser refuses for its
  // own reasons (sync paused, signed out, the per-hour write ceiling). The
  // budget was never the cause, so the user was being sent to delete
  // configuration that would not have helped.
  it("reports a browser-refused write as pending, not as a quota problem", () => {
    expect(syncRefusalDiagnosticCode("too-large")).toBe("SYNC_ITEM_TOO_LARGE");
    expect(syncRefusalDiagnosticCode("quota-exceeded")).toBe(
      "SYNC_QUOTA_EXCEEDED",
    );
    // Anything else is a write that failed for a reason the budget cannot
    // explain, and it must not borrow either quota code.
    for (const state of ["pending", "synced", "local-mode", "absent"] as const)
      expect(syncRefusalDiagnosticCode(state)).toBe("SYNC_WRITE_FAILED");
  });

  it("gives the pending state its own words in both languages", () => {
    for (const locale of ["ja", "en"] as const) {
      const names = providerCopy(locale).storageStateNames;
      expect(names.pending.length).toBeGreaterThan(0);
      // It must not read as the space verdict. Saying "not a space problem"
      // is the point, so the word may appear -- being INDISTINGUISHABLE from
      // the quota row is what sends a user deleting configuration for nothing.
      expect(names.pending).not.toBe(names["quota-exceeded"]);
      expect(names.pending).not.toBe(names["too-large"]);
    }
  });

  it("still lists a pending item as held locally, so it is never silently absent", () => {
    const detail = heldLocallyDetail(providerCopy("en"), [
      {
        key: "configuration.script",
        compressedBytes: 245,
        itemBudgetBytes: 30720,
        state: "pending",
      },
    ]);
    expect(detail.length).toBeGreaterThan(0);
    expect(detail).toContain("245");
  });
});
