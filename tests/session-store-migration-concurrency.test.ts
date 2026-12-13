import { describe, expect, it } from "vitest";
import {
  ChromeStorageSessionRegistryRepository,
  SESSION_REGISTRY_NOT_EXTENSIBLE,
} from "../src/infrastructure/session-registry-repository";
import { SnapshotCommitOwner } from "../src/infrastructure/snapshot-commit-owner";
import type { LocalOnlyArea } from "../src/infrastructure/storage-areas";

const area = (): LocalOnlyArea => {
  const store: Record<string, unknown> = {};
  return {
    get: async (key: string) => ({ [key]: store[key] }),
    set: async (values: Record<string, unknown>) => {
      Object.assign(store, values);
    },
    remove: async (key: string) => {
      delete store[key];
    },
  };
};

// THE AUTHORITY IS GIVEN, NOT TAKEN — and a constructor parameter can only say
// the first half. A subclass that calls `super(new SnapshotCommitOwner(), …)`
// type-checks perfectly and has a second head over the same key: two queues,
// so two writers that neither wait for nor see one another, which is the exact
// failure a single writer exists to remove.
describe("a repository built by extending the repository", () => {
  it("cannot hand itself the authority to write", () => {
    class SecondHead extends ChromeStorageSessionRegistryRepository {
      constructor() {
        super(new SnapshotCommitOwner(), area());
      }
    }

    expect(() => new SecondHead()).toThrow(SESSION_REGISTRY_NOT_EXTENSIBLE);
  });

  it("cannot do it by passing the one it was given, either", () => {
    const owner = new SnapshotCommitOwner();
    class SameHead extends ChromeStorageSessionRegistryRepository {}

    expect(() => new SameHead(owner, area())).toThrow(
      SESSION_REGISTRY_NOT_EXTENSIBLE,
    );
    expect(
      () => new ChromeStorageSessionRegistryRepository(owner, area()),
    ).not.toThrow();
  });
});
