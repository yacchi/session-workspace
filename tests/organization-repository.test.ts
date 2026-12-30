import { afterEach, describe, expect, it, vi } from "vitest";

import {
  EMPTY_ORGANIZATION_RECORD,
  ORGANIZATION_STORAGE_KEY,
  type OrganizationRecord,
} from "../src/domain/organization-record";
import {
  ChromeStorageOrganizationRepository,
  MANAGED_ORGANIZATION_DOCUMENT_KEY,
  MANAGED_ORGANIZATION_LOCATION_KEY,
  watchManagedOrganization,
  watchOrganizationRecord,
  type ManagedArea,
  type OrganizationChangeEvents,
} from "../src/infrastructure/organization-repository";
import type { KeyValueArea } from "../src/infrastructure/storage-areas";

class MemoryArea implements KeyValueArea {
  readonly value: Record<string, unknown> = {};
  rejectGet = false;
  setCalls = 0;

  async get(key: string): Promise<Record<string, unknown>> {
    await Promise.resolve();
    if (this.rejectGet) throw new Error("get failed");
    return structuredClone(
      this.value[key] === undefined ? {} : { [key]: this.value[key] },
    );
  }

  async set(items: Record<string, unknown>): Promise<void> {
    await Promise.resolve();
    this.setCalls += 1;
    for (const [key, value] of Object.entries(items)) {
      this.value[key] = structuredClone(value);
    }
  }

  async remove(key: string): Promise<void> {
    await Promise.resolve();
    delete this.value[key];
  }
}

const managedWith = (result: Record<string, unknown> | Error): ManagedArea => ({
  get: () =>
    result instanceof Error ? Promise.reject(result) : Promise.resolve(result),
});

class CapturingEvents implements OrganizationChangeEvents {
  listener: Parameters<OrganizationChangeEvents["addListener"]>[0] | undefined;

  addListener(
    listener: Parameters<OrganizationChangeEvents["addListener"]>[0],
  ): void {
    this.listener = listener;
  }

  fire(
    changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
    areaName: string,
  ): void {
    this.listener?.(changes, areaName);
  }

  removeListener(
    listener: Parameters<OrganizationChangeEvents["removeListener"]>[0],
  ): void {
    if (this.listener === listener) this.listener = undefined;
  }
}

const recordWith = (
  overrides: Partial<OrganizationRecord>,
): OrganizationRecord => ({
  ...EMPTY_ORGANIZATION_RECORD,
  ...overrides,
});

const validRecord = recordWith({ skipped: ["provider:alpha"] });

let lockTail: Promise<unknown> = Promise.resolve();
const lockNames: string[] = [];

const stubLocks = (): void => {
  lockTail = Promise.resolve();
  lockNames.length = 0;
  vi.stubGlobal("navigator", {
    locks: {
      request: (name: string, callback: () => Promise<unknown>) => {
        lockNames.push(name);
        const run = lockTail.then(() => callback());
        lockTail = run.catch(() => undefined);
        return run;
      },
    },
  });
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ChromeStorageOrganizationRepository.readManagedDocument", () => {
  it("returns the exact managed document text", async () => {
    const repository = new ChromeStorageOrganizationRepository(
      new MemoryArea(),
      managedWith({ [MANAGED_ORGANIZATION_DOCUMENT_KEY]: '{"version":1}' }),
    );
    await expect(repository.readManagedDocument()).resolves.toBe(
      '{"version":1}',
    );
  });

  it.each([
    ["no policy installed", {}],
    ["an empty string", { [MANAGED_ORGANIZATION_DOCUMENT_KEY]: "" }],
    ["a non-string value", { [MANAGED_ORGANIZATION_DOCUMENT_KEY]: 5 }],
    ["an object value", { [MANAGED_ORGANIZATION_DOCUMENT_KEY]: {} }],
  ])("returns null for %s", async (_label, result) => {
    const repository = new ChromeStorageOrganizationRepository(
      new MemoryArea(),
      managedWith(result),
    );
    await expect(repository.readManagedDocument()).resolves.toBeNull();
  });

  it("returns null when the managed read rejects", async () => {
    const repository = new ChromeStorageOrganizationRepository(
      new MemoryArea(),
      managedWith(new Error("not set")),
    );
    await expect(repository.readManagedDocument()).resolves.toBeNull();
  });
});

describe("ChromeStorageOrganizationRepository.readManagedLocation", () => {
  it("returns the parsed organization location from the managed policy", async () => {
    const repository = new ChromeStorageOrganizationRepository(
      new MemoryArea(),
      managedWith({
        [MANAGED_ORGANIZATION_LOCATION_KEY]: {
          sso_start_url: "https://example.awsapps.com/start",
          sso_region: "us-east-1",
          sso_account_id: "111122223333",
          sso_role_name: "ConfigReader",
        },
      }),
    );
    await expect(repository.readManagedLocation()).resolves.toEqual({
      startUrl: "https://example.awsapps.com/start",
      region: "us-east-1",
      accountId: "111122223333",
      rolePatterns: ["ConfigReader"],
    });
  });

  it("returns null for a malformed managed location", async () => {
    const repository = new ChromeStorageOrganizationRepository(
      new MemoryArea(),
      managedWith({
        [MANAGED_ORGANIZATION_LOCATION_KEY]: {
          sso_start_url: "https://example.awsapps.com/start",
          sso_region: "us-east-1",
        },
      }),
    );
    await expect(repository.readManagedLocation()).resolves.toBeNull();
  });

  it("returns null when the managed read rejects", async () => {
    const repository = new ChromeStorageOrganizationRepository(
      new MemoryArea(),
      managedWith(new Error("not set")),
    );
    await expect(repository.readManagedLocation()).resolves.toBeNull();
  });
});

describe("ChromeStorageOrganizationRepository.read", () => {
  it("returns the empty record when nothing is stored", async () => {
    const repository = new ChromeStorageOrganizationRepository(
      new MemoryArea(),
      managedWith({}),
    );
    expect(await repository.read()).toEqual(EMPTY_ORGANIZATION_RECORD);
  });

  it("returns the empty record for a malformed stored value", async () => {
    const area = new MemoryArea();
    area.value[ORGANIZATION_STORAGE_KEY] = { version: 2 };
    const repository = new ChromeStorageOrganizationRepository(
      area,
      managedWith({}),
    );
    expect(await repository.read()).toEqual(EMPTY_ORGANIZATION_RECORD);
  });

  it("returns the empty record when the local read rejects", async () => {
    const area = new MemoryArea();
    area.rejectGet = true;
    const repository = new ChromeStorageOrganizationRepository(
      area,
      managedWith({}),
    );
    expect(await repository.read()).toEqual(EMPTY_ORGANIZATION_RECORD);
  });
});

describe("ChromeStorageOrganizationRepository.write", () => {
  it("rejects an invalid record without touching storage", async () => {
    const area = new MemoryArea();
    const repository = new ChromeStorageOrganizationRepository(
      area,
      managedWith({}),
    );
    await expect(
      repository.write({
        ...EMPTY_ORGANIZATION_RECORD,
        status: "bogus" as unknown as OrganizationRecord["status"],
      }),
    ).rejects.toThrow("ORGANIZATION_RECORD_INVALID");
    expect(area.setCalls).toBe(0);
  });

  it("stores a valid record under the organization key", async () => {
    const area = new MemoryArea();
    const repository = new ChromeStorageOrganizationRepository(
      area,
      managedWith({}),
    );
    await repository.write(validRecord);
    expect(area.value[ORGANIZATION_STORAGE_KEY]).toEqual(validRecord);
  });
});

describe("ChromeStorageOrganizationRepository.update", () => {
  it("serializes concurrent read-modify-writes under the organization lock", async () => {
    stubLocks();
    const repository = new ChromeStorageOrganizationRepository(
      new MemoryArea(),
      managedWith({}),
    );
    const addSkipped = (entry: string) => (record: OrganizationRecord) =>
      recordWith({ skipped: [...record.skipped, entry] });

    await Promise.all([
      repository.update(addSkipped("provider:alpha")),
      repository.update(addSkipped("tagRule:beta")),
    ]);

    expect(await repository.read()).toEqual(
      recordWith({ skipped: ["provider:alpha", "tagRule:beta"] }),
    );
    expect(lockNames).toEqual(["arw-organization", "arw-organization"]);
  });

  it("releases the lock when the change throws", async () => {
    stubLocks();
    const repository = new ChromeStorageOrganizationRepository(
      new MemoryArea(),
      managedWith({}),
    );
    await expect(
      repository.update(() => {
        throw new Error("change failed");
      }),
    ).rejects.toThrow("change failed");

    await expect(
      repository.update((record) =>
        recordWith({ ...record, skipped: ["provider:gamma"] }),
      ),
    ).resolves.toEqual(recordWith({ skipped: ["provider:gamma"] }));
  });
});

describe("watchOrganizationRecord", () => {
  it("reports a local change to the organization record", () => {
    const events = new CapturingEvents();
    const received: OrganizationRecord[] = [];
    watchOrganizationRecord((record) => received.push(record), events);

    events.fire(
      { [ORGANIZATION_STORAGE_KEY]: { newValue: validRecord } },
      "local",
    );

    expect(received).toEqual([validRecord]);
  });

  it("reports a removed record as the empty record", () => {
    const events = new CapturingEvents();
    const received: OrganizationRecord[] = [];
    watchOrganizationRecord((record) => received.push(record), events);

    events.fire(
      { [ORGANIZATION_STORAGE_KEY]: { oldValue: validRecord } },
      "local",
    );

    expect(received).toEqual([EMPTY_ORGANIZATION_RECORD]);
  });

  it.each([
    ["sync", { [ORGANIZATION_STORAGE_KEY]: { newValue: validRecord } }],
    ["managed", { [ORGANIZATION_STORAGE_KEY]: { newValue: validRecord } }],
    ["local", { "settings.ui": { newValue: {} } }],
  ])("ignores %s changes to other areas or keys", (areaName, changes) => {
    const events = new CapturingEvents();
    const onChange = vi.fn();
    watchOrganizationRecord(onChange, events);

    events.fire(changes, areaName);

    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("watchManagedOrganization", () => {
  it.each([
    MANAGED_ORGANIZATION_DOCUMENT_KEY,
    MANAGED_ORGANIZATION_LOCATION_KEY,
  ])("fires once when the managed key %s changes", (key) => {
    const events = new CapturingEvents();
    const onChange = vi.fn();
    watchManagedOrganization(onChange, events);

    events.fire({ [key]: {} }, "managed");

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("fires once when both managed keys change together", () => {
    const events = new CapturingEvents();
    const onChange = vi.fn();
    watchManagedOrganization(onChange, events);

    events.fire(
      {
        [MANAGED_ORGANIZATION_DOCUMENT_KEY]: {},
        [MANAGED_ORGANIZATION_LOCATION_KEY]: {},
      },
      "managed",
    );

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["local", MANAGED_ORGANIZATION_DOCUMENT_KEY],
    ["local", MANAGED_ORGANIZATION_LOCATION_KEY],
    ["managed", "otherKey"],
  ])("ignores a change in area %s for key %s", (areaName, key) => {
    const events = new CapturingEvents();
    const onChange = vi.fn();
    watchManagedOrganization(onChange, events);

    events.fire({ [key]: {} }, areaName);

    expect(onChange).not.toHaveBeenCalled();
  });
});
