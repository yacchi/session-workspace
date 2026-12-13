import { describe, expect, it } from "vitest";

import { persistUiSettingsPatch } from "../src/application/ui-settings-writer";
import {
  DEFAULT_UI_SETTINGS,
  type UiSettings,
} from "../src/domain/ui-settings";

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const storeWith = (settings: UiSettings) => {
  const written: UiSettings[] = [];
  return {
    written,
    store: {
      read: async () => ({ settings }),
      write: async (next: UiSettings) => {
        written.push(next);
      },
    },
  };
};

const sharedRecord = (initial: UiSettings) => {
  let current = initial;
  const storeOver = () => ({
    read: async () => {
      const snapshot = current;
      await tick();
      return { settings: snapshot };
    },
    write: async (next: UiSettings) => {
      await tick();
      current = next;
    },
  });
  return { storeOver, current: () => current };
};

const failingOn = (operation: "read" | "write") => ({
  read: async () => {
    await tick();
    if (operation === "read") {
      throw new Error("quota");
    }
    return { settings: DEFAULT_UI_SETTINGS };
  },
  write: async () => {
    await tick();
    if (operation === "write") {
      throw new Error("quota");
    }
  },
});

describe("Changing one preference", () => {
  it("keeps every preference the change was not about", async () => {
    const current: UiSettings = {
      ...DEFAULT_UI_SETTINGS,
      locale: "ja",
      theme: "dark",
      lifecycleAutomationEnabled: false,
      autoRefreshIntervalMinutes: 60,
      renewalNoticeSeconds: 8,
    };
    const { store, written } = storeWith(current);

    expect(await persistUiSettingsPatch(store, { theme: "light" })).toBe(true);

    expect(written).toEqual([{ ...current, theme: "light" }]);
  });

  it("writes a record the repository will accept, not a fragment", async () => {
    const { store, written } = storeWith(DEFAULT_UI_SETTINGS);

    await persistUiSettingsPatch(store, { locale: "ja" });

    expect(Object.keys(written[0]).sort()).toEqual(
      Object.keys(DEFAULT_UI_SETTINGS).sort(),
    );
  });

  it("reports a failure rather than throwing into the interaction", async () => {
    const failing = {
      read: async () => ({ settings: DEFAULT_UI_SETTINGS }),
      write: async () => {
        throw new Error("quota");
      },
    };

    expect(await persistUiSettingsPatch(failing, { locale: "ja" })).toBe(false);
  });
});

describe("Changing preferences from several pages", () => {
  it("keeps both of two overlapping changes to different preferences", async () => {
    const shared = sharedRecord({
      ...DEFAULT_UI_SETTINGS,
      theme: "dark",
      locale: "en",
    });

    const results = await Promise.all([
      persistUiSettingsPatch(shared.storeOver(), { theme: "light" }),
      persistUiSettingsPatch(shared.storeOver(), { locale: "ja" }),
    ]);

    expect(results).toEqual([true, true]);
    expect(shared.current()).toEqual({
      ...DEFAULT_UI_SETTINGS,
      theme: "light",
      locale: "ja",
    });
  });

  it.each(["read", "write"] as const)(
    "a failing %s answers false and does not block the next change",
    async (operation) => {
      const shared = sharedRecord(DEFAULT_UI_SETTINGS);

      const results = await Promise.all([
        persistUiSettingsPatch(failingOn(operation), { theme: "light" }),
        persistUiSettingsPatch(shared.storeOver(), { locale: "ja" }),
      ]);

      expect(results).toEqual([false, true]);
      expect(shared.current().locale).toBe("ja");
    },
  );

  it("waits while another page holds the lock", async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    void navigator.locks.request("arw-ui-settings", () => held);

    let reads = 0;
    const store = {
      read: async () => {
        reads += 1;
        return { settings: DEFAULT_UI_SETTINGS };
      },
      write: async () => undefined,
    };

    const patch = persistUiSettingsPatch(store, { locale: "ja" });
    await tick();
    await tick();
    expect(reads).toBe(0);

    release();
    expect(await patch).toBe(true);
    expect(reads).toBe(1);
  });
});
