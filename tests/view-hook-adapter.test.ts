import { afterEach, describe, expect, it, vi } from "vitest";

import type { ScriptResponse } from "../src/shared/script-messages";
import type {
  ControlsRequestPayload,
  VisibleProfilesRequestPayload,
} from "../src/domain/view-hooks";
import { SandboxScriptAdapter } from "../src/infrastructure/sandbox-script-adapter";
import type {
  SandboxFramePort,
  SandboxWindowPort,
} from "../src/infrastructure/sandbox-frame";

class FakeSandboxFrame implements SandboxFramePort {
  created = 0;
  recreated = 0;
  unavailable = false;
  current: { postMessage: (message: unknown) => void } | null = null;
  readonly posted: unknown[] = [];

  ready(): Promise<SandboxWindowPort | null> {
    if (this.unavailable) {
      return Promise.resolve(null);
    }
    if (!this.current) {
      this.created += 1;
      this.current = { postMessage: (message) => this.posted.push(message) };
    }
    return Promise.resolve(this.current);
  }

  recreate(): void {
    this.recreated += 1;
    this.current = null;
  }
}

const parentWindowFake = () => {
  const listeners = new Set<(event: MessageEvent<unknown>) => void>();
  return {
    listeners,
    port: {
      addEventListener: (
        _type: "message",
        listener: (event: MessageEvent<unknown>) => void,
      ) => listeners.add(listener),
      removeEventListener: (
        _type: "message",
        listener: (event: MessageEvent<unknown>) => void,
      ) => listeners.delete(listener),
    },
    deliver: (source: unknown, origin: string, data: unknown) => {
      for (const listener of [...listeners]) {
        listener({ source, origin, data } as unknown as MessageEvent<unknown>);
      }
    },
  };
};

const functionSource =
  "const pipeline = () => []; function visibleProfiles(p) { return p; }";
const nonce = "aaaaaaaaaaaaaaaa";
const profile = {
  name: "dev-admin",
  label: "dev-admin",
  accountRef: "210987654321",
  accountName: null,
  roleName: "ExampleRole",
  tags: ["dev"],
  source: null,
  priority: null,
  region: null,
};
const input: VisibleProfilesRequestPayload = {
  functionSource,
  profiles: [profile],
  context: {
    controls: { showAll: false },
    current: { accountId: "210987654321", profileName: "dev-admin" },
    sessions: [
      {
        profileName: "dev-admin",
        accountId: "210987654321",
        expiresAt: 1_753_578_123_000,
      },
    ],
    enterable: ["dev-admin"],
    tags: ["dev"],
    order: "name",
    tagRules: [{ tag: "dev", listed: "always" }],
  },
};
const controlsInput: ControlsRequestPayload = {
  functionSource,
  context: input.context,
};

const adapterFor = () => {
  const parent = parentWindowFake();
  const frame = new FakeSandboxFrame();
  const adapter = new SandboxScriptAdapter(parent.port, frame, () => nonce, 50);
  return { adapter, frame, parent };
};

const deliver = async (
  parent: ReturnType<typeof parentWindowFake>,
  frame: FakeSandboxFrame,
  payload: unknown,
): Promise<void> => {
  await Promise.resolve();
  parent.deliver(frame.current, "null", {
    protocolVersion: 1,
    nonce,
    type: "SCRIPT_RESULT",
    payload,
  });
};

describe("sandbox view-hook adapter", () => {
  afterEach(() => vi.useRealTimers());

  it("posts describe requests and returns the boolean answer", async () => {
    const { adapter, frame, parent } = adapterFor();
    const pending = adapter.describeViewHooks(functionSource);

    await deliver(parent, frame, {
      kind: "view-hooks",
      controls: true,
      visibleProfiles: true,
    });

    expect(frame.posted).toStrictEqual([
      {
        protocolVersion: 1,
        nonce,
        type: "DESCRIBE_VIEW_HOOKS",
        payload: { functionSource },
      },
    ]);
    await expect(pending).resolves.toStrictEqual({
      ok: true,
      kind: "view-hooks",
      controls: true,
      visibleProfiles: true,
    });
  });

  it("maps a script without controls", async () => {
    const { adapter, frame, parent } = adapterFor();
    const pending = adapter.describeViewHooks(functionSource);

    await deliver(parent, frame, {
      kind: "view-hooks",
      controls: false,
      visibleProfiles: true,
    });

    await expect(pending).resolves.toStrictEqual({
      ok: true,
      kind: "view-hooks",
      controls: false,
      visibleProfiles: true,
    });
  });

  it("posts controls input and returns controls", async () => {
    const { adapter, frame, parent } = adapterFor();
    const pending = adapter.controls(controlsInput);
    const controls = [
      {
        kind: "toggle" as const,
        id: "showAll",
        label: "Show all",
        default: false,
      },
    ];

    await deliver(parent, frame, { kind: "controls", controls });

    expect(frame.posted).toStrictEqual([
      {
        protocolVersion: 1,
        nonce,
        type: "RUN_CONTROLS",
        payload: controlsInput,
      },
    ]);
    await expect(pending).resolves.toStrictEqual({
      ok: true,
      kind: "controls",
      controls,
    });
  });

  it("posts visible profile input and returns profile names", async () => {
    const { adapter, frame, parent } = adapterFor();
    const pending = adapter.visibleProfiles(input);

    await deliver(parent, frame, {
      kind: "visible-profiles",
      names: ["dev-admin"],
    });

    expect(frame.posted).toStrictEqual([
      {
        protocolVersion: 1,
        nonce,
        type: "RUN_VISIBLE_PROFILES",
        payload: input,
      },
    ]);
    await expect(pending).resolves.toStrictEqual({
      ok: true,
      kind: "visible-profiles",
      names: ["dev-admin"],
    });
  });

  type Call = (adapter: SandboxScriptAdapter) => Promise<unknown>;
  const crossedKinds: [string, Call, ScriptResponse["payload"]][] = [
    [
      "visible-profiles to describeViewHooks",
      (adapter) => adapter.describeViewHooks(functionSource),
      { kind: "visible-profiles", names: ["dev-admin"] },
    ],
    [
      "view-hooks to visibleProfiles",
      (adapter) => adapter.visibleProfiles(input),
      { kind: "view-hooks", controls: false, visibleProfiles: true },
    ],
    [
      "visible-profiles to controls",
      (adapter) => adapter.controls(controlsInput),
      { kind: "visible-profiles", names: ["dev-admin"] },
    ],
    [
      "controls to visibleProfiles",
      (adapter) => adapter.visibleProfiles(input),
      { kind: "controls", controls: [] },
    ],
    [
      "syntax-valid to describeViewHooks",
      (adapter) => adapter.describeViewHooks(functionSource),
      { kind: "syntax-valid" },
    ],
    [
      "view-hooks to validateSyntax",
      (adapter) => adapter.validateSyntax(functionSource),
      { kind: "view-hooks", controls: false, visibleProfiles: true },
    ],
  ];

  it.each(crossedKinds)(
    "rejects a %s answer for the wrong request",
    async (_name, call, payload) => {
      const { adapter, frame, parent } = adapterFor();
      const pending = call(adapter);

      await deliver(parent, frame, payload);

      await expect(pending).resolves.toStrictEqual({
        ok: false,
        code: "SCRIPT_MESSAGE_INVALID",
        detail: null,
      });
    },
  );

  it("maps controls failure detail", async () => {
    const { adapter, frame, parent } = adapterFor();
    const pending = adapter.controls(controlsInput);
    const detail = "controls has to return an array of controls.";

    await deliver(parent, frame, {
      kind: "failure",
      code: "SCRIPT_RESULT_INVALID",
      detail,
    });

    await expect(pending).resolves.toStrictEqual({
      ok: false,
      code: "SCRIPT_RESULT_INVALID",
      detail,
    });
  });

  it.each([
    [undefined, null],
    [
      "visibleProfiles returned a non-array.",
      "visibleProfiles returned a non-array.",
    ],
  ] as const)(
    "maps failure detail %s to %s",
    async (detail, expectedDetail) => {
      const { adapter, frame, parent } = adapterFor();
      const pending = adapter.visibleProfiles(input);
      await deliver(parent, frame, {
        kind: "failure",
        code: "SCRIPT_RESULT_INVALID",
        ...(detail === undefined ? {} : { detail }),
      });

      await expect(pending).resolves.toStrictEqual({
        ok: false,
        code: "SCRIPT_RESULT_INVALID",
        detail: expectedDetail,
      });
    },
  );

  it("times out by recreating the frame and removing the listener", async () => {
    vi.useFakeTimers();
    const { adapter, frame, parent } = adapterFor();
    const pending = adapter.describeViewHooks(functionSource);

    await vi.advanceTimersByTimeAsync(50);

    await expect(pending).resolves.toStrictEqual({
      ok: false,
      code: "SCRIPT_TIMEOUT",
      detail: null,
    });
    expect(frame.recreated).toBe(1);
    expect(parent.listeners.size).toBe(0);
  });

  it("rejects an empty visible profile source before creating a frame", async () => {
    const { adapter, frame } = adapterFor();

    await expect(
      adapter.visibleProfiles({ ...input, functionSource: "" }),
    ).resolves.toStrictEqual({
      ok: false,
      code: "SCRIPT_MESSAGE_INVALID",
      detail: null,
    });
    expect(frame.created).toBe(0);
  });

  it("reports an unavailable sandbox and recreates its frame", async () => {
    const { adapter, frame } = adapterFor();
    frame.unavailable = true;

    await expect(
      adapter.describeViewHooks(functionSource),
    ).resolves.toStrictEqual({
      ok: false,
      code: "SCRIPT_SANDBOX_UNAVAILABLE",
      detail: null,
    });
    expect(frame.recreated).toBe(1);
  });
});
