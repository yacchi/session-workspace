import type { Locale } from "../domain/locale";
import { validateWorkerPingResponse } from "../shared/messages";
import {
  requestFromBackground,
  type ExtensionRequestDeps,
} from "./extension-request";
import {
  workerLivenessCopyEn,
  type WorkerLivenessCopy,
} from "../locales/en/worker-liveness";
import { workerLivenessCopyJa } from "../locales/ja/worker-liveness";
import { workerLivenessCopyZhCN } from "../locales/zh-CN/worker-liveness";
import { workerLivenessCopyZhTW } from "../locales/zh-TW/worker-liveness";
import { workerLivenessCopyKo } from "../locales/ko/worker-liveness";
import { workerLivenessCopyDe } from "../locales/de/worker-liveness";
import { workerLivenessCopyFr } from "../locales/fr/worker-liveness";
import { workerLivenessCopyEs } from "../locales/es/worker-liveness";
import { workerLivenessCopyPtBR } from "../locales/pt-BR/worker-liveness";

export type WorkerLiveness = "answering" | "unresponsive";

export const WORKER_PING_BUDGET_MS = 5_000;
export const WORKER_PING_RETRY_MS = 200;

export interface WorkerLivenessDeps extends ExtensionRequestDeps {
  setTimeout?: (run: () => void, ms: number) => unknown;
  clearTimeout?: (handle: unknown) => void;
}

export const probeWorker = (
  deps: WorkerLivenessDeps = {},
): Promise<WorkerLiveness> =>
  new Promise((resolve) => {
    const schedule =
      deps.setTimeout ??
      ((run: () => void, ms: number) => globalThis.setTimeout(run, ms));
    const cancel =
      deps.clearTimeout ??
      ((handle: unknown) =>
        globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>));
    let deadline: unknown = null;
    let retry: unknown = null;
    let settled = false;
    const finish = (state: WorkerLiveness): void => {
      if (settled) return;
      settled = true;
      if (deadline !== null) cancel(deadline);
      if (retry !== null) cancel(retry);
      resolve(state);
    };
    const attempt = (): void => {
      if (settled) return;
      requestFromBackground<true>(
        {
          message: (requestId: string) => ({
            protocolVersion: 1,
            requestId,
            type: "WORKER_PING",
            payload: {},
          }),
          validate: (response, requestId) =>
            validateWorkerPingResponse(response, requestId) ? true : null,
          failure: "Worker did not answer.",
        },
        deps,
      ).then(
        () => finish("answering"),
        () => {
          if (settled) return;
          retry = schedule(() => {
            retry = null;
            attempt();
          }, WORKER_PING_RETRY_MS);
        },
      );
    };
    deadline = schedule(() => finish("unresponsive"), WORKER_PING_BUDGET_MS);
    attempt();
  });

const COPY: Record<Locale, WorkerLivenessCopy> = {
  en: workerLivenessCopyEn,
  ja: workerLivenessCopyJa,
  "zh-CN": workerLivenessCopyZhCN,
  "zh-TW": workerLivenessCopyZhTW,
  ko: workerLivenessCopyKo,
  de: workerLivenessCopyDe,
  fr: workerLivenessCopyFr,
  es: workerLivenessCopyEs,
  "pt-BR": workerLivenessCopyPtBR,
};

export const workerUnresponsiveText = (locale: Locale): string =>
  COPY[locale].unresponsive;

export interface RestartButton {
  readonly element: HTMLButtonElement;
  setLocale(locale: Locale): void;
}

export const createRestartButton = (
  locale: Locale,
  restart: () => void = () => chrome.runtime.reload(),
): RestartButton => {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "restart-extension";
  element.textContent = COPY[locale].restart;
  element.addEventListener("click", () => {
    element.disabled = true;
    restart();
  });
  return {
    element,
    setLocale: (next) => {
      element.textContent = COPY[next].restart;
    },
  };
};
