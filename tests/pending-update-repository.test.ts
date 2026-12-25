import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ChromeStoragePendingUpdateRepository,
  PENDING_UPDATE_KEY,
  watchPendingUpdate,
} from "../src/infrastructure/pending-update-repository";

type Change = { newValue?: unknown; oldValue?: unknown };
type ChangeListener = (changes: Record<string, Change>, area: string) => void;

const RUNNING = "0.4.3";
let session: Record<string, unknown> = {};
let sessionFails = false;
let changeListeners: ChangeListener[] = [];

const stubChrome = (): void => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: { getManifest: () => ({ version: RUNNING }) },
      storage: {
        session: {
          get: async (key: string) => {
            if (sessionFails) throw new Error("storage unavailable");
            return key in session ? { [key]: session[key] } : {};
          },
          set: async (items: Record<string, unknown>) => {
            Object.assign(session, items);
          },
        },
        onChanged: {
          addListener: (listener: ChangeListener) => {
            changeListeners.push(listener);
          },
        },
      },
    },
  });
};

beforeEach(() => {
  session = {};
  sessionFails = false;
  changeListeners = [];
  stubChrome();
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
  vi.restoreAllMocks();
});

describe("pending update repository", () => {
  it("reads back a version that is later than the running one", async () => {
    session[PENDING_UPDATE_KEY] = "0.4.4";

    await expect(
      new ChromeStoragePendingUpdateRepository().read(),
    ).resolves.toBe("0.4.4");
  });

  it("ignores a stale or equal pending version", async () => {
    const repository = new ChromeStoragePendingUpdateRepository();

    session[PENDING_UPDATE_KEY] = "0.4.2";
    await expect(repository.read()).resolves.toBeNull();

    session[PENDING_UPDATE_KEY] = RUNNING;
    await expect(repository.read()).resolves.toBeNull();
  });

  it("reads nothing when the stored value is not a version string", async () => {
    session[PENDING_UPDATE_KEY] = 440;

    await expect(
      new ChromeStoragePendingUpdateRepository().read(),
    ).resolves.toBeNull();
  });

  it("reads nothing when storage cannot be read", async () => {
    session[PENDING_UPDATE_KEY] = "0.4.4";
    sessionFails = true;

    await expect(
      new ChromeStoragePendingUpdateRepository().read(),
    ).resolves.toBeNull();
  });

  it("hands the page the version the worker wrote", async () => {
    const repository = new ChromeStoragePendingUpdateRepository();

    await repository.write("0.4.4");

    await expect(repository.read()).resolves.toBe("0.4.4");
  });

  it("reports a newly written session version while the page is open, and a stale one as nothing", () => {
    const handler = vi.fn();
    watchPendingUpdate(handler);
    const [listener] = changeListeners;

    listener?.({ [PENDING_UPDATE_KEY]: { newValue: "0.4.4" } }, "session");
    listener?.({ [PENDING_UPDATE_KEY]: { newValue: "0.4.3" } }, "session");
    listener?.({ [PENDING_UPDATE_KEY]: { newValue: "0.4.4" } }, "local");

    expect(handler.mock.calls).toEqual([["0.4.4"], [null]]);
  });
});
