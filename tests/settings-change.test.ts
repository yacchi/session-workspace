import { beforeEach, describe, expect, it, vi } from "vitest";

const writeBack = vi.hoisted(() => vi.fn());

vi.mock("../src/domain/settings-ini-write-back", () => ({
  writeSettingsBack: writeBack,
}));

import {
  persistSettingsChange,
  type SettingsWritePorts,
} from "../src/application/settings-change";
import { persistUiSettingsPatch } from "../src/application/ui-settings-writer";
import {
  DEFAULT_UI_SETTINGS,
  type UiSettings,
} from "../src/domain/ui-settings";

const RAW = "[sws-settings]\ntheme = dark\n";
const current: UiSettings = { ...DEFAULT_UI_SETTINGS, theme: "dark" };
const patch: Partial<UiSettings> = { theme: "light" };
const next: UiSettings = { ...current, theme: "light" };

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const okWrite = (text: string | null, sections: string[]) => ({
  ok: true,
  text,
  sections,
});

const portsWith = (
  overrides: {
    read?: () => Promise<{ settings: UiSettings }>;
    write?: (settings: UiSettings) => Promise<void>;
    appliedIni?: () => Promise<string | null>;
    activate?: (rawIni: string) => Promise<boolean>;
  } = {},
) => {
  const events: string[] = [];
  const writes: UiSettings[] = [];
  const store = {
    read: vi.fn(
      overrides.read ??
        (async () => {
          events.push("read");
          return { settings: current };
        }),
    ),
    write: vi.fn(
      overrides.write ??
        (async (settings: UiSettings) => {
          events.push("write");
          writes.push(settings);
        }),
    ),
  };
  const ports: SettingsWritePorts = {
    store,
    appliedIni: vi.fn(
      overrides.appliedIni ??
        (async () => {
          events.push("appliedIni");
          return RAW;
        }),
    ),
    activate: vi.fn(
      overrides.activate ??
        (async () => {
          events.push("activate");
          return true;
        }),
    ),
  };
  return { ports, events, writes };
};

beforeEach(() => {
  writeBack.mockReset();
});

describe("Saving a settings change", () => {
  it("writes the store, then activates the rewritten manual configuration", async () => {
    writeBack.mockReturnValue(okWrite("T", ["sws-settings"]));
    const { ports, events, writes } = portsWith();

    const outcome = await persistSettingsChange(ports, patch);

    expect(outcome).toEqual({
      kind: "saved",
      settings: next,
      written: ["sws-settings"],
    });
    expect(ports.activate).toHaveBeenCalledTimes(1);
    expect(ports.activate).toHaveBeenCalledWith("T");
    expect(writeBack).toHaveBeenCalledWith(RAW, current, next);
    expect(writes).toEqual([next]);
    expect(events).toEqual(["read", "appliedIni", "read", "write", "activate"]);
  });

  it("saves without activating when the write-back text is null", async () => {
    writeBack.mockReturnValue(okWrite(null, []));
    const { ports, writes } = portsWith();

    const outcome = await persistSettingsChange(ports, patch);

    expect(outcome).toEqual({ kind: "saved", settings: next, written: [] });
    expect(ports.activate).not.toHaveBeenCalled();
    expect(writes).toEqual([next]);
  });

  it.each([
    ["null", null],
    ["an empty string", ""],
    ["whitespace only", "  \n"],
  ])(
    "saves without any write-back when the manual configuration is %s",
    async (_label, applied) => {
      const { ports, writes } = portsWith({
        appliedIni: async () => applied,
      });

      const outcome = await persistSettingsChange(ports, patch);

      expect(outcome).toEqual({ kind: "saved", settings: next, written: [] });
      expect(writeBack).not.toHaveBeenCalled();
      expect(ports.activate).not.toHaveBeenCalled();
      expect(writes).toEqual([next]);
    },
  );

  it("saves without any write-back when reading the manual configuration rejects", async () => {
    const { ports, writes } = portsWith({
      appliedIni: () => Promise.reject(new Error("unreadable")),
    });

    const outcome = await persistSettingsChange(ports, patch);

    expect(outcome).toEqual({ kind: "saved", settings: next, written: [] });
    expect(writeBack).not.toHaveBeenCalled();
    expect(writes).toEqual([next]);
  });

  it("refuses the change before any store write or activation", async () => {
    writeBack.mockReturnValue({
      ok: false,
      section: "sws-tag prod",
      reason: "layout-unsupported",
    });
    const { ports, writes } = portsWith();

    const outcome = await persistSettingsChange(ports, patch);

    expect(outcome).toEqual({
      kind: "refused",
      section: "sws-tag prod",
      settings: current,
    });
    expect(writes).toEqual([]);
    expect(ports.activate).not.toHaveBeenCalled();
  });

  it("reports ini-failed without rolling the store back when activation returns false", async () => {
    writeBack.mockReturnValue(okWrite("T", ["sws-settings", "sws-tag prod"]));
    const { ports, writes } = portsWith({
      activate: async () => false,
    });

    const outcome = await persistSettingsChange(ports, patch);

    expect(outcome).toEqual({
      kind: "ini-failed",
      section: "sws-settings",
      settings: next,
    });
    expect(writes).toEqual([next]);
  });

  it("reports ini-failed without rolling the store back when activation rejects", async () => {
    writeBack.mockReturnValue(okWrite("T", ["sws-settings", "sws-tag prod"]));
    const { ports, writes } = portsWith({
      activate: () => Promise.reject(new Error("parse")),
    });

    const outcome = await persistSettingsChange(ports, patch);

    expect(outcome).toEqual({
      kind: "ini-failed",
      section: "sws-settings",
      settings: next,
    });
    expect(writes).toEqual([next]);
  });

  it("does not activate when the store write fails", async () => {
    writeBack.mockReturnValue(okWrite("T", ["sws-settings"]));
    const { ports } = portsWith({
      write: async () => {
        throw new Error("quota");
      },
    });

    const outcome = await persistSettingsChange(ports, patch);

    expect(outcome).toEqual({ kind: "not-saved" });
    expect(ports.activate).not.toHaveBeenCalled();
  });

  it("is not saved and writes nothing when the store read rejects", async () => {
    const { ports } = portsWith({
      read: () => Promise.reject(new Error("quota")),
    });

    const outcome = await persistSettingsChange(ports, patch);

    expect(outcome).toEqual({ kind: "not-saved" });
    expect(ports.appliedIni).not.toHaveBeenCalled();
    expect(writeBack).not.toHaveBeenCalled();
    expect(ports.activate).not.toHaveBeenCalled();
  });

  it("runs the next call after a call whose activation rejected and a call whose read rejected", async () => {
    writeBack.mockReturnValue(okWrite("T", ["sws-settings"]));
    const failedActivation = portsWith({
      activate: () => Promise.reject(new Error("parse")),
    });
    const failedRead = portsWith({
      read: () => Promise.reject(new Error("quota")),
    });
    const healthy = portsWith();

    const first = await persistSettingsChange(failedActivation.ports, patch);
    const second = await persistSettingsChange(failedRead.ports, patch);
    const third = await persistSettingsChange(healthy.ports, patch);

    expect(first.kind).toBe("ini-failed");
    expect(second).toEqual({ kind: "not-saved" });
    expect(third).toEqual({
      kind: "saved",
      settings: next,
      written: ["sws-settings"],
    });
  });

  it("saves when activation itself writes the store through the UI settings lock", async () => {
    writeBack.mockReturnValue(okWrite("T", ["sws-settings"]));
    const { ports, writes } = portsWith({
      activate: async () => {
        await persistUiSettingsPatch(ports.store, { locale: "ja" });
        return true;
      },
    });

    const outcome = await persistSettingsChange(ports, patch);

    expect(outcome).toEqual({
      kind: "saved",
      settings: next,
      written: ["sws-settings"],
    });
    expect(writes.length).toBeGreaterThan(0);
  });

  it("starts a second call only after the first has finished, and passes the activated text to its write-back", async () => {
    let applied = RAW;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    writeBack.mockReturnValue(okWrite("T", ["sws-settings"]));
    const { ports: firstPorts } = portsWith({
      activate: async () => {
        await gate;
        applied = "T";
        return true;
      },
      appliedIni: async () => applied,
    });
    const { ports: secondPorts } = portsWith({
      appliedIni: async () => applied,
    });

    const first = persistSettingsChange(firstPorts, patch);
    const second = persistSettingsChange(secondPorts, { theme: "system" });
    await tick();

    expect(firstPorts.store.read).toHaveBeenCalledTimes(2);
    expect(firstPorts.appliedIni).toHaveBeenCalledTimes(1);
    expect(secondPorts.store.read).not.toHaveBeenCalled();
    expect(secondPorts.appliedIni).not.toHaveBeenCalled();

    release();
    await first;
    await second;

    expect(writeBack).toHaveBeenCalledTimes(2);
    expect(writeBack.mock.calls[1][0]).toBe("T");
  });
});
