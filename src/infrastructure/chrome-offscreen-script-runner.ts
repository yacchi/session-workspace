import type { ProviderSourceScriptResult } from "../application/configuration-provider-coordinator";
import type { ScriptRunner } from "../application/cached-source-script";
import type { ScriptSource } from "../domain/script";
import {
  ChromeOffscreenDocument,
  type OffscreenDocumentPort,
} from "./offscreen-document";
import {
  validateProviderScriptBridgeResponse,
  type ProviderScriptBridgeRequest,
} from "../shared/provider-script-bridge";

export interface ScriptRunInputs {
  functionSource(): Promise<string>;
  previousIni(): Promise<string>;
}

export interface BridgeMessenger {
  send(request: unknown, callback: (raw: unknown) => void): void;
  lastError(): unknown;
}

const chromeMessenger = (): BridgeMessenger => ({
  send: (request, callback) => {
    chrome.runtime.sendMessage(request, callback);
  },
  lastError: () => chrome.runtime.lastError,
});

export class ChromeOffscreenScriptRunner implements ScriptRunner {
  constructor(
    private readonly inputs: ScriptRunInputs,
    private readonly document: OffscreenDocumentPort = new ChromeOffscreenDocument(),
    private readonly messenger: BridgeMessenger = chromeMessenger(),
    private readonly timeoutMs = 5_000,
  ) {}

  async run(input: {
    sources: ScriptSource[];
  }): Promise<ProviderSourceScriptResult> {
    const [functionSource, previousIni] = await Promise.all([
      this.inputs.functionSource(),
      this.inputs.previousIni(),
    ]);
    try {
      await this.document.acquire();
    } catch {
      return { ok: false, code: "SCRIPT_HOST_UNAVAILABLE" };
    }
    try {
      return await this.exchange({ functionSource, previousIni, ...input });
    } finally {
      await this.document.release();
    }
  }

  private exchange(payload: {
    functionSource: string;
    sources: ScriptSource[];
    previousIni: string;
  }): Promise<ProviderSourceScriptResult> {
    const nonce = crypto.randomUUID().replaceAll("-", "");
    const request: ProviderScriptBridgeRequest = {
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_PROVIDER_SOURCE",
      payload: {
        functionSource: payload.functionSource,
        sources: payload.sources,
        previousIni: payload.previousIni,
      },
    };
    return new Promise((resolve) => {
      let settled = false;
      const finish = (result: ProviderSourceScriptResult) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        resolve(result);
      };
      const timeout = setTimeout(
        () => finish({ ok: false, code: "SCRIPT_TIMEOUT" }),
        this.timeoutMs,
      );
      this.messenger.send(request, (raw: unknown) => {
        if (this.messenger.lastError()) {
          finish({ ok: false, code: "SCRIPT_HOST_UNAVAILABLE" });
          return;
        }
        const response = validateProviderScriptBridgeResponse(raw, nonce);
        finish(
          response?.ok
            ? {
                ok: true,
                rawIni: response.output,
                ...(response.expectationFailures === undefined
                  ? {}
                  : { expectationFailures: response.expectationFailures }),
              }
            : {
                ok: false,
                code: response?.code ?? "SCRIPT_MESSAGE_INVALID",
              },
        );
      });
    });
  }
}
