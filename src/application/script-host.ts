import { runInstalledScript, type InstalledScriptResult } from "./run-script";
import { SandboxScriptAdapter } from "../infrastructure/sandbox-script-adapter";
import { SandboxFrame } from "../infrastructure/sandbox-frame";
import type { ScriptSource } from "../domain/script";
import {
  validateProviderScriptBridgeRequest,
  type ProviderScriptBridgeResponse,
} from "../shared/provider-script-bridge";

const reportedCode = (
  code: string,
): ProviderScriptBridgeResponse extends { code: infer C } ? C : never => {
  const reported = [
    "SCRIPT_TIMEOUT",
    "SCRIPT_SANDBOX_UNAVAILABLE",
    "SCRIPT_NONDETERMINISTIC",
    "SCRIPT_MESSAGE_INVALID",
    "SCRIPT_CONTRACT_MISMATCH",
  ];
  return (
    reported.includes(code) ? code : "SCRIPT_RESULT_INVALID"
  ) as ProviderScriptBridgeResponse extends { code: infer C } ? C : never;
};

export interface ScriptHost {
  handle(
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response: ProviderScriptBridgeResponse) => void,
  ): boolean;
}

export const createScriptHost = (
  deps: {
    run?: (input: {
      functionSource: string;
      sources: ScriptSource[];
      previousIni: string;
    }) => Promise<InstalledScriptResult>;
    extensionId?: () => string;
  } = {},
): ScriptHost => {
  const run =
    deps.run ??
    ((input) =>
      runInstalledScript(
        new SandboxScriptAdapter(window, new SandboxFrame()),
        input,
      ));
  const extensionId = deps.extensionId ?? (() => chrome.runtime.id);

  return {
    handle(message, sender, sendResponse) {
      const request = validateProviderScriptBridgeRequest(message);
      const id = extensionId();
      if (
        !request ||
        sender.id !== id ||
        sender.tab ||
        (sender.url !== undefined &&
          sender.url !== `chrome-extension://${id}/service-worker.js`)
      )
        return false;
      void run(request.payload)
        .then((result) => {
          sendResponse(
            result.ok
              ? {
                  protocolVersion: 1,
                  nonce: request.nonce,
                  type: "PROVIDER_SCRIPT_RESULT",
                  ok: true,
                  output: result.output,
                  ...(result.expectationFailures === undefined
                    ? {}
                    : { expectationFailures: result.expectationFailures }),
                }
              : {
                  protocolVersion: 1,
                  nonce: request.nonce,
                  type: "PROVIDER_SCRIPT_RESULT",
                  ok: false,
                  code: reportedCode(result.code),
                },
          );
        })
        .catch(() =>
          sendResponse({
            protocolVersion: 1,
            nonce: request.nonce,
            type: "PROVIDER_SCRIPT_RESULT",
            ok: false,
            code: "SCRIPT_MESSAGE_INVALID",
          }),
        );
      return true;
    },
  };
};

export const installScriptHost = (host: ScriptHost): void => {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) =>
    host.handle(message, sender, sendResponse as never),
  );
};
