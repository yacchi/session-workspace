import {
  rememberedControlStates,
  resolveControlStates,
  visibleNamesAmong,
  VIEW_HOOK_TIMEOUT_MS,
  type ControlStates,
  type DeclaredControl,
  type ViewHookExecutor,
  type ViewHookInput,
  type ViewHookResult,
} from "../domain/view-hooks";
import type { ViewControlStateStore } from "../infrastructure/view-control-state-repository";

export const POPUP_VIEW_HOOK_FAILED = "POPUP_VIEW_HOOK_FAILED";

export const mayDeclareViewHooks = (source: string): boolean =>
  /\b(?:controls|visibleProfiles)\b/.test(source);

export interface PopupViewHooksDeps {
  readSource: () => Promise<string | null>;
  executor: () => ViewHookExecutor;
  store: ViewControlStateStore;
  input: () => ViewHookInput | null;
  apply: (names: readonly string[] | null) => void;
  showControls: (
    controls: readonly DeclaredControl[],
    states: ControlStates,
  ) => void;
  record: (detail: {
    phase: "describe" | "controls" | "visible";
    code: string;
  }) => void;
}

export interface PopupViewHooks {
  start(): void;
  declaresVisible(): Promise<boolean>;
  refresh(): Promise<void>;
  setControl(id: string, value: boolean | string): void;
}

export const createPopupViewHooks = (
  deps: PopupViewHooksDeps,
): PopupViewHooks => {
  let outcome: Promise<boolean> | null = null;
  let settled: boolean | null = null;
  let abandoned = false;
  let ready = false;
  let failed = false;
  let source: string | null = null;
  let executor: ViewHookExecutor | null = null;
  let declaresControls = false;
  let remembered: ControlStates = {};
  let shown: readonly DeclaredControl[] = [];
  let running: Promise<void> | null = null;
  let followUp: Promise<void> | null = null;

  const invalidResult = (): ViewHookResult => ({
    ok: false,
    code: "SCRIPT_MESSAGE_INVALID",
    detail: null,
  });

  const describe = async (): Promise<boolean> => {
    source = await deps.readSource().catch(() => null);
    if (source === null || !mayDeclareViewHooks(source)) {
      return false;
    }

    try {
      executor = deps.executor();
      const result = await executor
        .describeViewHooks(source)
        .catch(() => invalidResult());
      if (abandoned) {
        return false;
      }
      if (!result.ok) {
        deps.record({ phase: "describe", code: result.code });
        return false;
      }
      if (result.kind !== "view-hooks") {
        deps.record({
          phase: "describe",
          code: "SCRIPT_MESSAGE_INVALID",
        });
        return false;
      }
      if (result.visibleProfiles === false) {
        return false;
      }
      const stored = await deps.store.read().catch(() => undefined);
      if (abandoned) {
        return false;
      }
      declaresControls = result.controls;
      remembered = rememberedControlStates(stored);
      ready = true;
      return true;
    } catch {
      if (abandoned) {
        return false;
      }
      deps.record({ phase: "describe", code: "SCRIPT_MESSAGE_INVALID" });
      return false;
    }
  };

  const start = (): void => {
    if (outcome !== null) {
      return;
    }
    outcome = describe();
    void outcome.then((value) => {
      settled = value;
    });
  };

  const declaresVisible = (): Promise<boolean> => {
    start();
    if (abandoned) {
      return Promise.resolve(false);
    }
    if (settled !== null) {
      return Promise.resolve(settled);
    }
    const currentOutcome = outcome;
    if (currentOutcome === null) {
      return Promise.resolve(false);
    }
    return new Promise<boolean>((resolve) => {
      let finished = false;
      const finish = (value: boolean): void => {
        if (finished) {
          return;
        }
        finished = true;
        clearTimeout(timer);
        resolve(value);
      };
      const timer = setTimeout(() => {
        if (settled !== null) {
          finish(settled);
          return;
        }
        abandoned = true;
        finish(false);
      }, VIEW_HOOK_TIMEOUT_MS);
      void currentOutcome.then((value) => {
        finish(value);
      });
    });
  };

  const fail = (phase: "controls" | "visible", code: string): void => {
    failed = true;
    deps.record({ phase, code });
    deps.apply(null);
    deps.showControls([], {});
  };

  const ask = (
    send: () => Promise<ViewHookResult>,
  ): Promise<ViewHookResult> => {
    try {
      return Promise.resolve(send()).then(
        (result) => result,
        () => invalidResult(),
      );
    } catch {
      return Promise.resolve(invalidResult());
    }
  };

  const run = async (
    functionSource: string,
    target: ViewHookExecutor,
    input: ViewHookInput,
  ): Promise<void> => {
    const chosen = { ...remembered };
    let returned: DeclaredControl[] = [];
    if (declaresControls) {
      const declared = await ask(() =>
        target.controls({
          functionSource,
          context: { ...input.context, controls: chosen },
        }),
      );
      if (!declared.ok || declared.kind !== "controls") {
        fail(
          "controls",
          declared.ok ? "SCRIPT_MESSAGE_INVALID" : declared.code,
        );
        return;
      }
      returned = declared.controls;
    }
    const states = resolveControlStates(returned, chosen);
    const answer = await ask(() =>
      target.visibleProfiles({
        functionSource,
        profiles: input.profiles,
        context: { ...input.context, controls: states },
      }),
    );
    if (!answer.ok || answer.kind !== "visible-profiles") {
      fail("visible", answer.ok ? "SCRIPT_MESSAGE_INVALID" : answer.code);
      return;
    }
    if (followUp === null) {
      shown = returned;
      deps.showControls(returned, states);
      deps.apply(
        visibleNamesAmong(
          answer.names,
          input.profiles.map((profile) => profile.name),
        ),
      );
    }
  };

  const call = (): Promise<void> => {
    if (source === null || executor === null || !ready || failed) {
      return Promise.resolve();
    }
    const input = deps.input();
    if (input === null) {
      return Promise.resolve();
    }
    const current = run(source, executor, input).then(() => {
      running = null;
    });
    running = current;
    return current;
  };

  const refresh = (): Promise<void> => {
    if (!ready || failed) {
      return Promise.resolve();
    }
    if (running === null) {
      return call();
    }
    if (followUp === null) {
      followUp = running.then(() => {
        followUp = null;
        return call();
      });
    }
    return followUp;
  };

  const setControl = (id: string, value: boolean | string): void => {
    if (!ready || failed) {
      return;
    }
    const control = shown.find((candidate) => candidate.id === id);
    if (control === undefined) {
      return;
    }
    const valid =
      (control.kind === "toggle" && typeof value === "boolean") ||
      (control.kind === "select" &&
        typeof value === "string" &&
        control.options.some((option) => option.value === value));
    if (!valid) {
      return;
    }
    remembered = { ...remembered, [id]: value };
    void deps.store.write(remembered);
    void refresh();
  };

  return { start, declaresVisible, refresh, setControl };
};
