import { SCRIPT_TIMEOUT_MS, type ScriptSource } from "../domain/script";
import {
  createProviderDiagnosticEvent,
  type ProviderDiagnosticsSink,
} from "../domain/provider-diagnostics";
import type {
  ControlsRequestPayload,
  ViewHookExecutor,
  ViewHookResult,
  VisibleProfilesRequestPayload,
} from "../domain/view-hooks";
import {
  validateScriptRequest,
  validateScriptResponse,
  type DescribeViewHooksRequest,
  type EffectiveProfileFields,
  type InspectScriptRequest,
  type RunControlsRequest,
  type RunScriptRequest,
  type RunVisibleProfilesRequest,
  type ScriptRequest,
  type ScriptResponse,
  type ValidateScriptRequest,
} from "../shared/script-messages";
import type { ScriptFailureCode } from "../domain/script";
import type { SandboxFramePort, SandboxWindowPort } from "./sandbox-frame";
import { attemptReport } from "./storage-areas";

export type ScriptAdapterResult =
  | { ok: true; kind: "syntax-valid" }
  | {
      ok: true;
      kind: "output";
      output: string;
      expectationFailures?: string[];
    }
  | { ok: true; kind: "inspection"; result: string; truncated: boolean }
  | { ok: false; code: ScriptFailureCode; detail: string | null };

export interface ScriptExecutor {
  validateSyntax(functionSource: string): Promise<ScriptAdapterResult>;
  run(input: {
    functionSource: string;
    sources: ScriptSource[];
    previousIni: string;
  }): Promise<ScriptAdapterResult>;
  inspect(input: {
    functionSource: string;
    sources: ScriptSource[];
    effective: EffectiveProfileFields[];
  }): Promise<ScriptAdapterResult>;
}

interface ParentWindowPort {
  addEventListener(
    type: "message",
    listener: (event: MessageEvent<unknown>) => void,
  ): void;
  removeEventListener(
    type: "message",
    listener: (event: MessageEvent<unknown>) => void,
  ): void;
}

const DIAGNOSTIC_PROVIDER_ID = "script";

type AdapterFailure = {
  ok: false;
  code: ScriptFailureCode;
  detail: string | null;
};

export class SandboxScriptAdapter implements ScriptExecutor, ViewHookExecutor {
  constructor(
    private readonly parentWindow: ParentWindowPort,
    private readonly frame: SandboxFramePort,
    private readonly nonce: () => string = () =>
      crypto.randomUUID().replaceAll("-", ""),
    private readonly timeoutMs = SCRIPT_TIMEOUT_MS,
    private readonly diagnostics?: ProviderDiagnosticsSink,
    private readonly now: () => number = Date.now,
  ) {}

  validateSyntax(functionSource: string): Promise<ScriptAdapterResult> {
    const request: ValidateScriptRequest = {
      protocolVersion: 1,
      nonce: this.nonce(),
      type: "VALIDATE_SCRIPT",
      payload: { functionSource },
    };
    return this.execute(request, (payload) => this.result(payload));
  }

  run(input: {
    functionSource: string;
    sources: ScriptSource[];
    previousIni: string;
  }): Promise<ScriptAdapterResult> {
    const request: RunScriptRequest = {
      protocolVersion: 1,
      nonce: this.nonce(),
      type: "RUN_SCRIPT",
      payload: input,
    };
    return this.execute(request, (payload) => this.result(payload));
  }

  inspect(input: {
    functionSource: string;
    sources: ScriptSource[];
    effective: EffectiveProfileFields[];
  }): Promise<ScriptAdapterResult> {
    const request: InspectScriptRequest = {
      protocolVersion: 1,
      nonce: this.nonce(),
      type: "INSPECT_SCRIPT",
      payload: input,
    };
    return this.execute(request, (payload) => this.result(payload));
  }

  describeViewHooks(functionSource: string): Promise<ViewHookResult> {
    const request: DescribeViewHooksRequest = {
      protocolVersion: 1,
      nonce: this.nonce(),
      type: "DESCRIBE_VIEW_HOOKS",
      payload: { functionSource },
    };
    return this.execute(request, (payload) => {
      if (payload.kind !== "view-hooks") {
        return null;
      }
      return {
        ok: true,
        kind: "view-hooks",
        controls: payload.controls,
        visibleProfiles: payload.visibleProfiles,
      };
    });
  }

  controls(input: ControlsRequestPayload): Promise<ViewHookResult> {
    const request: RunControlsRequest = {
      protocolVersion: 1,
      nonce: this.nonce(),
      type: "RUN_CONTROLS",
      payload: input,
    };
    return this.execute(request, (payload) => {
      if (payload.kind !== "controls") {
        return null;
      }
      return { ok: true, kind: "controls", controls: payload.controls };
    });
  }

  visibleProfiles(
    input: VisibleProfilesRequestPayload,
  ): Promise<ViewHookResult> {
    const request: RunVisibleProfilesRequest = {
      protocolVersion: 1,
      nonce: this.nonce(),
      type: "RUN_VISIBLE_PROFILES",
      payload: input,
    };
    return this.execute(request, (payload) => {
      if (payload.kind !== "visible-profiles") {
        return null;
      }
      return { ok: true, kind: "visible-profiles", names: payload.names };
    });
  }

  private record(code: ScriptFailureCode, phase: string): void {
    attemptReport(() =>
      this.diagnostics?.append(
        createProviderDiagnosticEvent({
          at: this.now(),
          providerId: DIAGNOSTIC_PROVIDER_ID,
          area: "script",
          level: "error",
          code,
          detail: { phase },
        }),
      ),
    );
  }

  private unavailable(phase: string): AdapterFailure {
    this.record("SCRIPT_SANDBOX_UNAVAILABLE", phase);
    this.frame.recreate();
    return { ok: false, code: "SCRIPT_SANDBOX_UNAVAILABLE", detail: null };
  }

  private async execute<R>(
    request: ScriptRequest,
    map: (payload: ScriptResponse["payload"]) => R | null,
  ): Promise<R | AdapterFailure> {
    if (!validateScriptRequest(request)) {
      return { ok: false, code: "SCRIPT_MESSAGE_INVALID", detail: null };
    }
    let target: SandboxWindowPort | null;
    try {
      target = await this.frame.ready();
    } catch {
      return this.unavailable("frame-ready");
    }
    if (!target) {
      return this.unavailable("frame-ready");
    }
    const bound = target;
    return new Promise((resolve) => {
      let settled = false;
      const finish = (result: R | AdapterFailure) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timeout);
        this.parentWindow.removeEventListener("message", listener);
        resolve(result);
      };
      const listener = (event: MessageEvent<unknown>) => {
        if (event.source !== bound || event.origin !== "null") {
          return;
        }
        const response = validateScriptResponse(event.data, request.nonce);
        if (!response) {
          finish({
            ok: false,
            code: "SCRIPT_MESSAGE_INVALID",
            detail: null,
          });
          return;
        }
        const { payload } = response;
        if (payload.kind === "failure") {
          finish({
            ok: false,
            code: payload.code,
            detail: payload.detail ?? null,
          });
          return;
        }
        const result = map(payload);
        finish(
          result ?? {
            ok: false,
            code: "SCRIPT_MESSAGE_INVALID",
            detail: null,
          },
        );
      };
      const timeout = setTimeout(() => {
        this.record("SCRIPT_TIMEOUT", "run");
        this.frame.recreate();
        finish({ ok: false, code: "SCRIPT_TIMEOUT", detail: null });
      }, this.timeoutMs);
      this.parentWindow.addEventListener("message", listener);
      try {
        bound.postMessage(request, "*");
      } catch {
        finish(this.unavailable("post"));
      }
    });
  }

  private result(
    payload: ScriptResponse["payload"],
  ): ScriptAdapterResult | null {
    if (payload.kind === "syntax-valid") {
      return { ok: true, kind: "syntax-valid" };
    }
    if (payload.kind === "output") {
      return {
        ok: true,
        kind: "output",
        output: payload.output,
        ...(payload.expectationFailures === undefined
          ? {}
          : { expectationFailures: payload.expectationFailures }),
      };
    }
    if (payload.kind === "inspection") {
      return {
        ok: true,
        kind: "inspection",
        result: payload.result,
        truncated: payload.truncated,
      };
    }
    return null;
  }
}
