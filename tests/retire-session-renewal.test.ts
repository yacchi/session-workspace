import { describe, expect, it, vi } from "vitest";

import { retireSessionRenewal } from "../src/application/retire-session-renewal";

const ports = (names: string[]) => {
  const cleared: string[] = [];
  const removed: string[][] = [];
  return {
    cleared,
    removed,
    ports: {
      alarms: {
        getAll: async () => names.map((name) => ({ name })),
        clear: async (name: string) => {
          cleared.push(name);
          return true;
        },
      },
      session: {
        remove: async (keys: string[]) => {
          removed.push(keys);
        },
      },
    },
  };
};

describe("retiring the automatic session renewal state", () => {
  it("clears only the retired alarms and removes the retired session keys", async () => {
    const {
      ports: given,
      cleared,
      removed,
    } = ports([
      "arw-renewal:console.aws.amazon.com|slot-a",
      "arw-session-expiry",
      "arw-renewal:console.aws.amazon.com|slot-b",
    ]);

    await retireSessionRenewal(given);

    expect(cleared.sort()).toEqual([
      "arw-renewal:console.aws.amazon.com|slot-a",
      "arw-renewal:console.aws.amazon.com|slot-b",
    ]);
    expect(removed).toEqual([["session.renewalRuntime", "renewal.operations"]]);
  });

  it("leaves the expiry alarm alone when there is nothing to retire", async () => {
    const { ports: given, cleared } = ports(["arw-session-expiry"]);
    const clear = vi.spyOn(given.alarms, "clear");

    await retireSessionRenewal(given);

    expect(cleared).toEqual([]);
    expect(clear).not.toHaveBeenCalled();
  });
});
