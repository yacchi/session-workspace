import { afterEach, describe, expect, it, vi } from "vitest";
import type { ListedProfile } from "../examples/script";
import {
  createPopupViewHooks,
  mayDeclareViewHooks,
} from "../src/application/popup-view-hooks";
import type {
  DeclaredControl,
  ViewHookExecutor,
  ViewHookResult,
} from "../src/domain/view-hooks";
import {
  ChromeStorageViewControlStateRepository,
  VIEW_CONTROL_STATES_STORAGE_KEY,
} from "../src/infrastructure/view-control-state-repository";
import type { ViewControlStateStore } from "../src/infrastructure/view-control-state-repository";

const controls: DeclaredControl[] = [
  { kind: "toggle", id: "mine", label: "Mine", default: false },
  {
    kind: "select",
    id: "env",
    label: "Env",
    options: [
      { value: "dev", label: "Dev" },
      { value: "prd", label: "Prd" },
    ],
    default: "dev",
  },
];

const profiles: ListedProfile[] = [
  {
    name: "a",
    label: "A",
    accountRef: "210987654321",
    accountName: null,
    roleName: "ReadOnly",
    tags: [],
    source: null,
    priority: null,
    region: null,
  },
  {
    name: "b",
    label: "B",
    accountRef: "111111111111",
    accountName: null,
    roleName: "ReadOnly",
    tags: [],
    source: null,
    priority: null,
    region: null,
  },
];

const context = {
  current: null,
  sessions: [],
  enterable: ["a"],
  tags: [],
  order: "name" as const,
  tagRules: [],
};

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
};

const viewHooksResult = (
  overrides: Partial<Extract<ViewHookResult, { kind: "view-hooks" }>> = {},
): ViewHookResult => ({
  ok: true,
  kind: "view-hooks",
  controls: true,
  visibleProfiles: true,
  ...overrides,
});

const createHarness = (options?: {
  source?: string | null;
  stored?: unknown;
  describe?: Promise<ViewHookResult>;
  input?: () => { profiles: ListedProfile[]; context: typeof context } | null;
}) => {
  const describeViewHooks = vi.fn(
    async (): Promise<ViewHookResult> => options?.describe ?? viewHooksResult(),
  );
  const visibleProfiles = vi.fn<ViewHookExecutor["visibleProfiles"]>(
    async () => ({ ok: true, kind: "visible-profiles", names: ["a"] }),
  );
  const executor = {
    describeViewHooks,
    controls: vi.fn<ViewHookExecutor["controls"]>(async () => ({
      ok: true,
      kind: "controls",
      controls,
    })),
    visibleProfiles,
  };
  const store: ViewControlStateStore = {
    read: vi.fn(async () => options?.stored),
    write: vi.fn(async () => undefined),
  };
  const deps = {
    readSource: vi.fn(async () => options?.source ?? "visibleProfiles"),
    executor: vi.fn(() => executor),
    store,
    input: vi.fn(options?.input ?? (() => ({ profiles, context }))),
    apply: vi.fn(),
    showControls: vi.fn(),
    record: vi.fn(),
  };
  return { deps, executor, store };
};

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  vi.useRealTimers();
});

describe("mayDeclareViewHooks", () => {
  it("matches hook declarations without matching longer identifiers", () => {
    expect(mayDeclareViewHooks("function controls() { return []; }")).toBe(
      true,
    );
    expect(mayDeclareViewHooks("visibleProfiles(p) {}")).toBe(true);
    expect(mayDeclareViewHooks("const controlsX = 1")).toBe(false);
    expect(mayDeclareViewHooks("return entries")).toBe(false);
  });
});

describe("createPopupViewHooks", () => {
  it("does not create an executor for a source without hooks", async () => {
    const harness = createHarness({ source: "return entries" });
    const hooks = createPopupViewHooks(harness.deps);

    await expect(hooks.declaresVisible()).resolves.toBe(false);
    expect(harness.deps.executor).not.toHaveBeenCalled();
  });

  it("passes remembered choices to controls and resolved states to visibleProfiles", async () => {
    const harness = createHarness({
      stored: { mine: true, env: "nope", old: "x" },
    });
    const hooks = createPopupViewHooks(harness.deps);

    await expect(hooks.declaresVisible()).resolves.toBe(true);
    expect(harness.deps.showControls).not.toHaveBeenCalled();

    await hooks.refresh();
    expect(harness.executor.controls).toHaveBeenCalledWith({
      functionSource: "visibleProfiles",
      context: { ...context, controls: { mine: true, env: "nope", old: "x" } },
    });
    expect(harness.executor.visibleProfiles).toHaveBeenCalledWith({
      functionSource: "visibleProfiles",
      profiles,
      context: { ...context, controls: { mine: true, env: "dev" } },
    });
    expect(harness.deps.showControls).toHaveBeenCalledWith(controls, {
      mine: true,
      env: "dev",
    });
    expect(harness.deps.apply).toHaveBeenCalledWith(["a"]);
    expect(harness.deps.input).toHaveBeenCalledTimes(1);
  });

  it("ignores a describe answer after the deadline", async () => {
    vi.useFakeTimers();
    const pending = new Promise<ViewHookResult>(() => undefined);
    const harness = createHarness({ describe: pending });
    const hooks = createPopupViewHooks(harness.deps);
    const visible = hooks.declaresVisible();

    await vi.advanceTimersByTimeAsync(500);
    await expect(visible).resolves.toBe(false);
    expect(harness.deps.showControls).not.toHaveBeenCalled();

    await hooks.refresh();
    expect(harness.executor.controls).not.toHaveBeenCalled();
    expect(harness.executor.visibleProfiles).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("coalesces refreshes across both hooks without showing stale answers", async () => {
    const declared = deferred<ViewHookResult>();
    const visible = deferred<ViewHookResult>();
    const harness = createHarness();
    harness.executor.controls.mockImplementationOnce(
      async () => declared.promise,
    );
    harness.executor.visibleProfiles
      .mockImplementationOnce(async () => visible.promise)
      .mockResolvedValueOnce({
        ok: true,
        kind: "visible-profiles",
        names: ["b"],
      });
    const hooks = createPopupViewHooks(harness.deps);
    await hooks.declaresVisible();

    const firstRefresh = hooks.refresh();
    expect(harness.executor.controls).toHaveBeenCalledTimes(1);
    expect(harness.executor.visibleProfiles).not.toHaveBeenCalled();
    const secondRefresh = hooks.refresh();

    declared.resolve({ ok: true, kind: "controls", controls });
    await tick();
    expect(harness.executor.visibleProfiles).toHaveBeenCalledTimes(1);
    expect(harness.executor.controls).toHaveBeenCalledTimes(1);
    const thirdRefresh = hooks.refresh();
    expect(harness.deps.apply).not.toHaveBeenCalled();
    expect(harness.deps.showControls).not.toHaveBeenCalled();

    visible.resolve({ ok: true, kind: "visible-profiles", names: ["a"] });
    await Promise.all([firstRefresh, secondRefresh, thirdRefresh]);
    expect(harness.executor.controls).toHaveBeenCalledTimes(2);
    expect(harness.executor.visibleProfiles).toHaveBeenCalledTimes(2);
    expect(harness.deps.apply).toHaveBeenCalledTimes(1);
    expect(harness.deps.apply).toHaveBeenCalledWith(["b"]);
    expect(harness.deps.showControls).toHaveBeenCalledTimes(1);
    expect(harness.deps.showControls).toHaveBeenCalledWith(controls, {
      mine: false,
      env: "dev",
    });
  });

  it("writes only remembered choices and refreshes without waiting for storage", async () => {
    const harness = createHarness({ stored: { old: "x" } });
    const never = new Promise<void>(() => undefined);
    harness.store.write = vi.fn(() => never);
    const hooks = createPopupViewHooks(harness.deps);
    await hooks.declaresVisible();
    await hooks.refresh();
    hooks.setControl("env", "prd");

    expect(harness.store.write).toHaveBeenCalledWith({
      old: "x",
      env: "prd",
    });
    expect(harness.executor.controls).toHaveBeenLastCalledWith({
      functionSource: "visibleProfiles",
      context: { ...context, controls: { old: "x", env: "prd" } },
    });
    await tick();
    expect(harness.executor.visibleProfiles).toHaveBeenLastCalledWith({
      functionSource: "visibleProfiles",
      profiles,
      context: { ...context, controls: { mine: false, env: "prd" } },
    });
    hooks.setControl("env", "qa");
    hooks.setControl("mine", "yes");
    hooks.setControl("missing", true);
    expect(harness.store.write).toHaveBeenCalledTimes(1);
    expect(harness.executor.controls).toHaveBeenCalledTimes(2);
  });

  it("remembers hidden choices but only accepts changes to the last shown controls", async () => {
    const harness = createHarness({ stored: { env: "prd" } });
    harness.executor.controls
      .mockResolvedValueOnce({ ok: true, kind: "controls", controls })
      .mockResolvedValueOnce({
        ok: true,
        kind: "controls",
        controls: [controls[0]],
      });
    const hooks = createPopupViewHooks(harness.deps);
    await hooks.declaresVisible();
    await hooks.refresh();
    await hooks.refresh();

    expect(harness.executor.controls).toHaveBeenLastCalledWith({
      functionSource: "visibleProfiles",
      context: { ...context, controls: { env: "prd" } },
    });
    expect(harness.executor.visibleProfiles).toHaveBeenLastCalledWith({
      functionSource: "visibleProfiles",
      profiles,
      context: { ...context, controls: { mine: false } },
    });
    expect(harness.deps.showControls).toHaveBeenLastCalledWith([controls[0]], {
      mine: false,
    });
    hooks.setControl("env", "dev");
    expect(harness.store.write).not.toHaveBeenCalled();
    hooks.setControl("mine", true);
    expect(harness.store.write).toHaveBeenCalledWith({
      env: "prd",
      mine: true,
    });
    await tick();
  });

  it("runs visibleProfiles with empty states when controls is not declared", async () => {
    const harness = createHarness({
      stored: { mine: true },
      describe: Promise.resolve(viewHooksResult({ controls: false })),
    });
    const hooks = createPopupViewHooks(harness.deps);
    await hooks.declaresVisible();
    await hooks.refresh();

    expect(harness.executor.controls).not.toHaveBeenCalled();
    expect(harness.executor.visibleProfiles).toHaveBeenCalledWith({
      functionSource: "visibleProfiles",
      profiles,
      context: { ...context, controls: {} },
    });
    expect(harness.deps.showControls).toHaveBeenCalledWith([], {});
    expect(harness.deps.apply).toHaveBeenCalledWith(["a"]);
  });

  it.each<{
    name: string;
    answer: ViewHookExecutor["controls"];
    code: string;
  }>([
    {
      name: "times out",
      answer: async () => ({
        ok: false,
        code: "SCRIPT_TIMEOUT",
        detail: null,
      }),
      code: "SCRIPT_TIMEOUT",
    },
    {
      name: "returns the wrong kind",
      answer: async () => ({
        ok: true,
        kind: "visible-profiles",
        names: ["a"],
      }),
      code: "SCRIPT_MESSAGE_INVALID",
    },
    {
      name: "rejects",
      answer: () => Promise.reject(new Error("failure")),
      code: "SCRIPT_MESSAGE_INVALID",
    },
    {
      name: "throws synchronously",
      answer: () => {
        throw new Error("failure");
      },
      code: "SCRIPT_MESSAGE_INVALID",
    },
  ])("fails permanently when controls $name", async ({ answer, code }) => {
    const harness = createHarness();
    harness.executor.controls.mockImplementationOnce(answer);
    const hooks = createPopupViewHooks(harness.deps);
    await hooks.declaresVisible();

    await hooks.refresh();
    expect(harness.deps.record).toHaveBeenCalledWith({
      phase: "controls",
      code,
    });
    expect(harness.deps.apply).toHaveBeenCalledWith(null);
    expect(harness.deps.showControls).toHaveBeenLastCalledWith([], {});
    expect(harness.executor.visibleProfiles).not.toHaveBeenCalled();

    await hooks.refresh();
    expect(harness.executor.controls).toHaveBeenCalledTimes(1);
    expect(harness.executor.visibleProfiles).not.toHaveBeenCalled();
  });

  it("fails permanently when a visible hook returns the wrong kind", async () => {
    const harness = createHarness();
    harness.executor.visibleProfiles.mockResolvedValueOnce(viewHooksResult());
    const hooks = createPopupViewHooks(harness.deps);
    await hooks.declaresVisible();

    await hooks.refresh();
    expect(harness.deps.record).toHaveBeenCalledWith({
      phase: "visible",
      code: "SCRIPT_MESSAGE_INVALID",
    });
    expect(harness.deps.apply).toHaveBeenCalledWith(null);
    expect(harness.deps.showControls).toHaveBeenLastCalledWith([], {});

    await hooks.refresh();
    expect(harness.executor.controls).toHaveBeenCalledTimes(1);
    expect(harness.executor.visibleProfiles).toHaveBeenCalledTimes(1);
  });
});

describe("ChromeStorageViewControlStateRepository", () => {
  it("reads raw values and contains storage failures", async () => {
    const area = {
      get: vi.fn(async () => ({
        [VIEW_CONTROL_STATES_STORAGE_KEY]: { mine: true },
      })),
      set: vi.fn(async () => undefined),
      remove: vi.fn(async () => undefined),
    };
    const repository = new ChromeStorageViewControlStateRepository(area);

    await expect(repository.read()).resolves.toEqual({ mine: true });
    area.get.mockRejectedValueOnce(new Error("failure"));
    await expect(repository.read()).resolves.toBeUndefined();
    area.set.mockRejectedValueOnce(new Error("failure"));
    await expect(repository.write({ mine: true })).resolves.toBeUndefined();
  });
});
