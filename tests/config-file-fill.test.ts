import { beforeEach, describe, expect, it, vi } from "vitest";

import { ChromeStorageConfigFileFillRepository } from "../src/infrastructure/config-file-fill-repository";
import {
  fillConfigFile,
  type ConfigFileFillPorts,
} from "../src/application/config-file-fill";
import { DEFAULT_UI_SETTINGS } from "../src/domain/ui-settings";
import type { ProviderEntry } from "../src/domain/provider-integration";
import { fillSettingsIni } from "../src/domain/settings-ini-write-back";
import { planProviderSessionAppend } from "../src/domain/provider-session-write-back";
import type { KeyValueArea } from "../src/infrastructure/storage-areas";

vi.mock("../src/domain/settings-ini-write-back", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../src/domain/settings-ini-write-back")
  >()),
  fillSettingsIni: vi.fn(),
}));
vi.mock("../src/domain/provider-session-write-back", () => ({
  planProviderSessionAppend: vi.fn(),
}));

type S3ProviderEntry = Extract<ProviderEntry, { kind: "s3" }>;

const READABLE = "[profile dev]\nregion = us-east-1\n";

const provider = (name: string): S3ProviderEntry => ({
  id: `s3-${name}`,
  name,
  kind: "s3",
  enabled: true,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: null,
  derivedFrom: null,
});

const makePorts = (
  overrides: Partial<ConfigFileFillPorts> = {},
): ConfigFileFillPorts => ({
  readIni: vi.fn(async () => READABLE),
  readSettings: vi.fn(async () => DEFAULT_UI_SETTINGS),
  providers: vi.fn(() => [provider("corp")]),
  activate: vi.fn(async () => true),
  filled: {
    read: vi.fn(async () => false),
    write: vi.fn(async () => {}),
  },
  ...overrides,
});

const fillOk = (text: string | null, count: number) => ({
  ok: true as const,
  text,
  count,
});

beforeEach(() => {
  vi.mocked(fillSettingsIni).mockReset();
  vi.mocked(planProviderSessionAppend).mockReset();
  vi.mocked(fillSettingsIni).mockReturnValue(fillOk(null, 0));
  vi.mocked(planProviderSessionAppend).mockReturnValue({ kind: "skip" });
});

describe("fillConfigFile and the project Provider", () => {
  const project: ProviderEntry = {
    id: "projects",
    name: "AWS projects",
    kind: "project",
    enabled: true,
  };

  it("declares aws_projects for an enabled project Provider the config file does not mention", async () => {
    const ports = makePorts({ providers: () => [project] });

    expect(await fillConfigFile(ports)).toEqual({ kind: "filled", count: 1 });
    expect(ports.activate).toHaveBeenCalledWith(
      expect.stringContaining("aws_projects = true"),
    );
  });

  it("leaves a config file that already sets aws_projects alone", async () => {
    const ports = makePorts({
      readIni: async () =>
        `${READABLE}\n[sws-settings]\naws_projects = false\n`,
      providers: () => [project],
    });

    expect(await fillConfigFile(ports)).toEqual({ kind: "filled", count: 0 });
    expect(ports.activate).not.toHaveBeenCalled();
  });

  it("declares nothing for a disabled project Provider", async () => {
    const ports = makePorts({
      providers: () => [{ ...project, enabled: false }],
    });

    expect(await fillConfigFile(ports)).toEqual({ kind: "filled", count: 0 });
    expect(ports.activate).not.toHaveBeenCalled();
  });
});

describe("fillConfigFile skipping", () => {
  it("skips when the mark is already set", async () => {
    const ports = makePorts({
      filled: {
        read: vi.fn(async () => true),
        write: vi.fn(async () => {}),
      },
    });
    expect(await fillConfigFile(ports)).toEqual({ kind: "skipped" });
    expect(ports.activate).not.toHaveBeenCalled();
    expect(ports.filled.write).not.toHaveBeenCalled();
  });

  it.each([
    ["disabled (null)", async () => null],
    ["disabled (blank)", async () => "  \n"],
    ["unreadable", async () => "not an ini"],
    ["readIni rejects", async () => Promise.reject(new Error("io"))],
  ])(
    "skips and writes no mark when the config file is %s",
    async (_, readIni) => {
      const ports = makePorts({ readIni });
      expect(await fillConfigFile(ports)).toEqual({ kind: "skipped" });
      expect(ports.activate).not.toHaveBeenCalled();
      expect(ports.filled.write).not.toHaveBeenCalled();
    },
  );

  it("skips when the providers are not loaded", async () => {
    const ports = makePorts({ providers: () => null });
    expect(await fillConfigFile(ports)).toEqual({ kind: "skipped" });
    expect(ports.activate).not.toHaveBeenCalled();
    expect(ports.filled.write).not.toHaveBeenCalled();
  });

  it("skips when providers() throws", async () => {
    const ports = makePorts({
      providers: () => {
        throw new Error("boom");
      },
    });
    expect(await fillConfigFile(ports)).toEqual({ kind: "skipped" });
    expect(ports.filled.write).not.toHaveBeenCalled();
  });

  it("skips when readSettings rejects", async () => {
    const ports = makePorts({
      readSettings: async () => Promise.reject(new Error("io")),
    });
    expect(await fillConfigFile(ports)).toEqual({ kind: "skipped" });
    expect(ports.filled.write).not.toHaveBeenCalled();
  });

  it("skips when the mark read rejects", async () => {
    const ports = makePorts({
      filled: {
        read: vi.fn(async () => Promise.reject(new Error("io"))),
        write: vi.fn(async () => {}),
      },
    });
    expect(await fillConfigFile(ports)).toEqual({ kind: "skipped" });
    expect(ports.activate).not.toHaveBeenCalled();
  });
});

describe("fillConfigFile outcomes", () => {
  it("refuses without writing when the settings fill is refused", async () => {
    vi.mocked(fillSettingsIni).mockReturnValue({
      ok: false,
      section: "sws-tag prod",
      reason: "not-expressible",
    });
    const ports = makePorts();
    expect(await fillConfigFile(ports)).toEqual({
      kind: "refused",
      section: "sws-tag prod",
    });
    expect(ports.activate).not.toHaveBeenCalled();
    expect(ports.filled.write).not.toHaveBeenCalled();
  });

  it("marks the file filled without activating when nothing is added", async () => {
    const ports = makePorts({ providers: () => [] });
    expect(await fillConfigFile(ports)).toEqual({
      kind: "filled",
      count: 0,
    });
    expect(ports.activate).not.toHaveBeenCalled();
    expect(ports.filled.write).toHaveBeenCalledTimes(1);
  });

  it("activates the appended text and marks the file filled", async () => {
    vi.mocked(fillSettingsIni).mockReturnValue(fillOk("T1", 2));
    vi.mocked(planProviderSessionAppend).mockReturnValue({
      kind: "append",
      text: "T2",
      entry: { ...provider("corp"), derivedFrom: "corp" },
      sessionName: "corp",
    });
    const ports = makePorts();
    expect(await fillConfigFile(ports)).toEqual({
      kind: "filled",
      count: 3,
    });
    expect(ports.activate).toHaveBeenCalledWith("T2");
    expect(ports.filled.write).toHaveBeenCalledTimes(1);
  });

  it("feeds the settings fill text into the first provider plan", async () => {
    vi.mocked(fillSettingsIni).mockReturnValue(fillOk("T1", 0));
    const ports = makePorts();
    await fillConfigFile(ports);
    expect(planProviderSessionAppend).toHaveBeenCalledWith(
      "T1",
      expect.any(Array),
      expect.objectContaining({ name: "corp" }),
    );
  });

  it("passes the applied text to the settings fill when the fill has no text", async () => {
    vi.mocked(fillSettingsIni).mockReturnValue(fillOk(null, 0));
    const ports = makePorts();
    await fillConfigFile(ports);
    expect(fillSettingsIni).toHaveBeenCalledWith(READABLE, DEFAULT_UI_SETTINGS);
  });

  it.each([
    ["activate returns false", async () => false],
    ["activate rejects", async () => Promise.reject(new Error("io"))],
  ])("fails without marking when %s", async (_, activate) => {
    vi.mocked(fillSettingsIni).mockReturnValue(fillOk("T1", 1));
    const ports = makePorts({ activate });
    expect(await fillConfigFile(ports)).toEqual({ kind: "failed" });
    expect(ports.filled.write).not.toHaveBeenCalled();
  });

  it("still reports filled when the mark write rejects", async () => {
    vi.mocked(fillSettingsIni).mockReturnValue(fillOk("T1", 1));
    vi.mocked(planProviderSessionAppend).mockReturnValue({
      kind: "append",
      text: "T2",
      entry: { ...provider("corp"), derivedFrom: "corp" },
      sessionName: "corp",
    });
    const ports = makePorts({
      filled: {
        read: vi.fn(async () => false),
        write: vi.fn(async () => Promise.reject(new Error("io"))),
      },
    });
    expect(await fillConfigFile(ports)).toEqual({
      kind: "filled",
      count: 2,
    });
  });
});

describe("fillConfigFile provider appends", () => {
  it("keeps going past a refused provider", async () => {
    const first = provider("first");
    const second = provider("second");
    vi.mocked(fillSettingsIni).mockReturnValue(fillOk(null, 0));
    vi.mocked(planProviderSessionAppend)
      .mockReturnValueOnce({
        kind: "refuse",
        reason: "name-taken",
        sessionName: "first",
      })
      .mockReturnValueOnce({
        kind: "append",
        text: "T2",
        entry: { ...second, derivedFrom: "second" },
        sessionName: "second",
      });
    const ports = makePorts({ providers: () => [first, second] });
    expect(await fillConfigFile(ports)).toEqual({
      kind: "filled",
      count: 1,
    });
    expect(ports.activate).toHaveBeenCalledWith("T2");
  });

  it("hands the appended entry and the new text to the next provider", async () => {
    const first = provider("first");
    const second = provider("second");
    const appended = { ...first, derivedFrom: "first" };
    vi.mocked(fillSettingsIni).mockReturnValue(fillOk(null, 0));
    vi.mocked(planProviderSessionAppend)
      .mockReturnValueOnce({
        kind: "append",
        text: "T2",
        entry: appended,
        sessionName: "first",
      })
      .mockReturnValueOnce({ kind: "skip" });
    const ports = makePorts({ providers: () => [first, second] });
    await fillConfigFile(ports);

    const calls = vi.mocked(planProviderSessionAppend).mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[1][0]).toBe("T2");
    expect(calls[1][1][0]).toEqual(appended);
    expect(calls[1][2]).toEqual(second);
  });

  it("does not activate when every provider is skipped", async () => {
    const ports = makePorts({ providers: () => [provider("corp")] });
    expect(await fillConfigFile(ports)).toEqual({
      kind: "filled",
      count: 0,
    });
    expect(ports.activate).not.toHaveBeenCalled();
  });
});

describe("ChromeStorageConfigFileFillRepository", () => {
  class MemoryLocalArea implements KeyValueArea {
    readonly values: Record<string, unknown> = {};

    async get(key: string): Promise<Record<string, unknown>> {
      return key in this.values ? { [key]: this.values[key] } : {};
    }

    async set(items: Record<string, unknown>): Promise<void> {
      Object.assign(this.values, items);
    }

    async remove(key: string): Promise<void> {
      delete this.values[key];
    }
  }

  it("reads true only when the stored value is exactly true", async () => {
    const area = new MemoryLocalArea();
    const repository = new ChromeStorageConfigFileFillRepository(area);
    expect(await repository.read()).toBe(false);

    area.values["settings.configFileFilled"] = "true";
    expect(await repository.read()).toBe(false);
    area.values["settings.configFileFilled"] = 1;
    expect(await repository.read()).toBe(false);
    area.values["settings.configFileFilled"] = {};
    expect(await repository.read()).toBe(false);

    area.values["settings.configFileFilled"] = true;
    expect(await repository.read()).toBe(true);
  });

  it("writes true under the storage key", async () => {
    const area = new MemoryLocalArea();
    await new ChromeStorageConfigFileFillRepository(area).write();
    expect(area.values).toEqual({ "settings.configFileFilled": true });
  });

  it("reads false and passes a failed write on when the area rejects", async () => {
    const area: KeyValueArea = {
      get: async () => Promise.reject(new Error("io")),
      set: async () => Promise.reject(new Error("io")),
      remove: async () => Promise.reject(new Error("io")),
    };
    const repository = new ChromeStorageConfigFileFillRepository(area);
    expect(await repository.read()).toBe(false);
    await expect(repository.write()).rejects.toThrow("io");
  });
});
