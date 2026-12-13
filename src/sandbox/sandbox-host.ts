import { executeScriptRequest } from "./script-runtime";
import {
  scriptFailure,
  validateScriptRequest,
  validateScriptResponse,
  type ScriptRequest,
  type ScriptResponse,
} from "../shared/script-messages";

export type ScriptRuntime = (request: ScriptRequest) => Promise<ScriptResponse>;

export interface SandboxParentMessage {
  source: unknown;
  origin: string;
  data: unknown;
}

const extensionOrigin = (value: string): boolean => {
  try {
    const url = new URL(value);
    return (
      url.protocol === "chrome-extension:" &&
      Boolean(url.hostname) &&
      url.username === "" &&
      url.password === "" &&
      url.port === "" &&
      (url.pathname === "" || url.pathname === "/") &&
      url.search === "" &&
      url.hash === ""
    );
  } catch {
    return false;
  }
};

const requestNonce = (value: unknown): string | null =>
  value &&
  typeof value === "object" &&
  "nonce" in value &&
  typeof (value as { nonce?: unknown }).nonce === "string" &&
  /^[A-Za-z0-9_-]{16,128}$/.test((value as { nonce: string }).nonce)
    ? (value as { nonce: string }).nonce
    : null;

export class ScriptSandboxHost {
  constructor(
    private readonly parentSource: unknown,
    private readonly runtime: ScriptRuntime,
    private readonly postToParent: (
      response: ScriptResponse,
      targetOrigin: string,
    ) => void,
  ) {}

  handleParentMessage(event: SandboxParentMessage): boolean {
    if (event.source !== this.parentSource || !extensionOrigin(event.origin))
      return false;
    const nonce = requestNonce(event.data);
    const request = validateScriptRequest(event.data);
    if (!request) {
      if (nonce)
        this.postToParent(
          scriptFailure(nonce, "SCRIPT_MESSAGE_INVALID"),
          event.origin,
        );
      return false;
    }
    const validatedNonce = request.nonce;
    const answer = (response: ScriptResponse) =>
      this.postToParent(response, event.origin);
    let running: Promise<ScriptResponse>;
    try {
      running = this.runtime(request);
    } catch {
      answer(scriptFailure(validatedNonce, "SCRIPT_SANDBOX_UNAVAILABLE"));
      return true;
    }
    void running.then(
      (response) =>
        answer(
          validateScriptResponse(response, validatedNonce) ??
            scriptFailure(validatedNonce, "SCRIPT_MESSAGE_INVALID"),
        ),
      () => answer(scriptFailure(validatedNonce, "SCRIPT_SANDBOX_UNAVAILABLE")),
    );
    return true;
  }
}

if (typeof window !== "undefined") {
  const host = new ScriptSandboxHost(
    window.parent,
    executeScriptRequest,
    (response, targetOrigin) =>
      window.parent.postMessage(response, targetOrigin),
  );
  window.addEventListener("message", (event) => {
    host.handleParentMessage(event);
  });
}
