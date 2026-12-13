import type { SessionDisplayLabel } from "../../application/session-label-service";
import type { Locale } from "../../domain/locale";
import { consoleSessionKey, type IdentitySlotKey } from "../../domain/session";
import {
  validateConsoleRenewalNoticeRequest,
  validateConsoleReloadingRequest,
  validateConsoleResumedRequest,
  validateConsoleResumePromptRequest,
  validateConsoleResumeResponse,
  validateConsoleSourceLapsedRequest,
  validateContentRequest,
  validateWorkerSender,
} from "../../shared/messages";
import { showRenewalNotice } from "./renewal-notice";
import { guard, guardAsync } from "../report-failure";
import {
  showResumeAwaitingSignIn,
  showResumeFailed,
  showResumePrompt,
  showResumeReloading,
  showResumeResumed,
  showResumeStale,
  showResumeUnderWay,
  showSourceLapsedNotice,
  standingResumePrompt,
  takeOverResumePress,
  type ResumePromptDocument,
} from "./resume-prompt";
import {
  handOffPress,
  listenForResumeHandoff,
  type HandoffDocument,
} from "./resume-handoff";
import { validateConsoleLifecycleRequest } from "../../shared/lifecycle-messages";
import { ConsoleDomAdapter, type ConsoleDocument } from "./console-dom-adapter";
import { SessionListDecorator } from "./session-list-decorator";
import {
  DEFAULT_CONSOLE_ENHANCEMENTS,
  type ConsoleEnhancements,
} from "../../domain/console-enhancements";
import {
  BoundedMutationReplay,
  mutationSenderContext,
} from "../../shared/mutation-replay";
import { lazyInjectedTheme } from "../injected-theme";
import {
  decideSignedOutDialogGuard,
  isSignInAgainLabel,
  SIGN_IN_AGAIN_MODAL_SELECTOR,
  type SignedOutGuardEvent,
} from "../../domain/signed-out-dialog-guard";

const RESUME_ANSWER_DEADLINE_MS = 30_000;

const SIGNED_OUT_GUARD_EVENTS: readonly SignedOutGuardEvent[] = [
  "pointerdown",
  "mousedown",
  "mouseup",
  "click",
  "keydown",
];

const guardSignedOutDialog = (
  document: Document,
  kind: SignedOutGuardEvent,
  event: Event,
  enabled: boolean,
): void => {
  const modal = document.querySelector(SIGN_IN_AGAIN_MODAL_SELECTOR);
  const target = event.target;
  const inside =
    modal !== null && target instanceof Node && modal.contains(target);
  const button = target instanceof Element ? target.closest("button") : null;
  const onSignInAgain =
    button !== null &&
    modal?.contains(button) === true &&
    isSignInAgainLabel(button.textContent ?? "");
  const decision = decideSignedOutDialogGuard({
    enabled,
    modalPresent: modal !== null,
    targetInsideModal: inside,
    targetIsSignInAgainButton: onSignInAgain,
    kind,
    key: event instanceof KeyboardEvent ? event.key : undefined,
  });
  if (decision === "pass") return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (decision === "swallow-and-reload") document.location.reload();
};

export function startConsoleContent(
  document: Document = window.document,
): void {
  const typedDocument = document as unknown as ConsoleDocument;
  const adapter = new ConsoleDomAdapter(typedDocument);
  let enhancements: ConsoleEnhancements = DEFAULT_CONSOLE_ENHANCEMENTS;
  const decorator = new SessionListDecorator(
    typedDocument,
    undefined,
    () => enhancements,
  );
  const replay = new BoundedMutationReplay();
  for (const kind of SIGNED_OUT_GUARD_EVENTS)
    document.defaultView?.addEventListener(
      kind,
      (event) =>
        guard("signed-out-dialog", () =>
          guardSignedOutDialog(
            document,
            kind,
            event,
            enhancements.signedOutDialogGuard,
          ),
        ),
      true,
    );
  const ensureTheme = lazyInjectedTheme(document);
  chrome.runtime.onMessage.addListener(
    (message: unknown, sender, sendResponse) => {
      return guard("console-message", () =>
        handle(message, sender, sendResponse),
      );
    },
  );
  const promptDocument = document as unknown as ResumePromptDocument;
  const handoffDocument = document as unknown as HandoffDocument;
  let pressedPrompt: { remove(): void } | null = null;
  const press = (locale: Locale): void => {
    const slotKey = consoleSessionKey(document.location.href);
    if (!slotKey) return;
    try {
      if (!chrome.runtime?.id) throw new Error("stale");
      void guardAsync("console-resume-answer", () =>
        answerPress(slotKey, locale),
      );
    } catch {
      if (!handOffPress(handoffDocument, slotKey, locale)) {
        ensureTheme();
        showResumeStale(promptDocument, locale);
      }
    }
  };
  const answerPress = async (
    slotKey: IdentitySlotKey,
    locale: Locale,
  ): Promise<void> => {
    const pressed = standingResumePrompt(promptDocument);
    pressedPrompt = pressed;
    const requestId = crypto.randomUUID();
    const answer = await Promise.race([
      chrome.runtime
        .sendMessage({
          protocolVersion: 1,
          requestId,
          type: "START_CONSOLE_RESUME",
          payload: { identitySlotKey: slotKey },
        })
        .then(
          (value: unknown) => validateConsoleResumeResponse(value, requestId),
          () => null,
        ),
      new Promise<null>((settle) => {
        setTimeout(() => settle(null), RESUME_ANSWER_DEADLINE_MS);
      }),
    ]);
    if (answer === null) {
      ensureTheme();
      showResumeFailed(promptDocument, locale, () => press(locale));
      return;
    }
    if (!answer.ok) {
      ensureTheme();
      showResumeFailed(
        promptDocument,
        locale,
        answer.retryable ? () => press(locale) : null,
      );
      return;
    }
    if (answer.state === "under-way") {
      ensureTheme();
      showResumeUnderWay(promptDocument, locale);
      return;
    }
    if (answer.state === "awaiting-sign-in") {
      ensureTheme();
      showResumeAwaitingSignIn(promptDocument, locale, pressed);
      return;
    }
    ensureTheme();
    showResumeResumed(promptDocument, locale, () => document.location.reload());
  };
  listenForResumeHandoff(
    document as unknown as Parameters<typeof listenForResumeHandoff>[0],
    () => {
      try {
        return Boolean(chrome.runtime?.id);
      } catch {
        return false;
      }
    },
    (locale) => {
      if (!takeOverResumePress(promptDocument, locale)) return false;
      press(locale);
      return true;
    },
  );
  const handle = (
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void,
  ): boolean => {
    {
      const lifecycle = validateConsoleLifecycleRequest(message);
      if (lifecycle && validateWorkerSender(sender)) {
        if (lifecycle.type === "OBSERVE_EXPIRED_STATE") {
          const result = adapter.observeExpired();
          sendResponse(
            result.kind === "supported"
              ? {
                  protocolVersion: 1,
                  requestId: lifecycle.requestId,
                  ok: true,
                  result: result.value
                    ? {
                        kind: "expired",
                        observedAt: result.value.observedAt,
                        identitySlotKey: result.value.identitySlotKey,
                        cause: result.value.cause,
                      }
                    : { kind: "not_expired" },
                }
              : {
                  protocolVersion: 1,
                  requestId: lifecycle.requestId,
                  ok: false,
                  code:
                    result.kind === "unsupported"
                      ? result.code
                      : "TEMPORARILY_UNAVAILABLE",
                },
          );
          return false;
        }
        void replay
          .run(
            mutationSenderContext(sender),
            lifecycle,
            () => adapter.openSignOutDialog(lifecycle.payload),
            () => ({
              kind: "unsupported" as const,
              code: "INCOMPATIBLE_STRUCTURE" as const,
            }),
          )
          .then((result) =>
            sendResponse(
              result.kind === "supported"
                ? {
                    protocolVersion: 1,
                    requestId: lifecycle.requestId,
                    ok: true,
                    result: {
                      kind: "dialog_verified",
                      observedAt: result.value.observedAt,
                      identitySlotKey: result.value.identitySlotKey,
                    },
                  }
                : {
                    protocolVersion: 1,
                    requestId: lifecycle.requestId,
                    ok: false,
                    code:
                      result.kind === "unsupported"
                        ? result.code
                        : "TEMPORARILY_UNAVAILABLE",
                  },
            ),
          );
        return true;
      }
      const resume = validateConsoleResumePromptRequest(message);
      if (resume && validateWorkerSender(sender)) {
        ensureTheme();
        showResumePrompt(
          promptDocument,
          resume.payload.profileName,
          resume.payload.locale,
          () => press(resume.payload.locale),
        );
        sendResponse({
          protocolVersion: 1,
          requestId: resume.requestId,
          ok: true,
        });
        return false;
      }
      const lapsed = validateConsoleSourceLapsedRequest(message);
      if (lapsed && validateWorkerSender(sender)) {
        ensureTheme();
        showSourceLapsedNotice(
          promptDocument,
          lapsed.payload.sourceProfileName,
          lapsed.payload.locale,
        );
        sendResponse({
          protocolVersion: 1,
          requestId: lapsed.requestId,
          ok: true,
        });
        return false;
      }
      const reloading = validateConsoleReloadingRequest(message);
      if (reloading && validateWorkerSender(sender)) {
        ensureTheme();
        showResumeReloading(
          promptDocument,
          reloading.payload.locale,
          pressedPrompt,
        );
        sendResponse({
          protocolVersion: 1,
          requestId: reloading.requestId,
          ok: true,
        });
        return false;
      }
      const resumed = validateConsoleResumedRequest(message);
      if (resumed && validateWorkerSender(sender)) {
        ensureTheme();
        showResumeResumed(
          document as unknown as ResumePromptDocument,
          resumed.payload.locale,
          () => document.location.reload(),
        );
        sendResponse({
          protocolVersion: 1,
          requestId: resumed.requestId,
          ok: true,
        });
        return false;
      }
      const notice = validateConsoleRenewalNoticeRequest(message);
      if (notice && validateWorkerSender(sender)) {
        if (enhancements.renewalNotice) ensureTheme();
        showRenewalNotice(
          document,
          notice.payload.profileName,
          notice.payload.seconds,
          enhancements.renewalNotice,
        );
        sendResponse({
          protocolVersion: 1,
          requestId: notice.requestId,
          ok: true,
        });
        return false;
      }
      const request = validateContentRequest(message);
      if (!request || !validateWorkerSender(sender)) return false;
      if (request.type === "CONSOLE_OBSERVATION_REQUEST") {
        sendResponse({
          protocolVersion: 1,
          requestId: request.requestId,
          ok: true,
          result: adapter.observe(),
        });
        return false;
      }
      if (request.type === "OPEN_NATIVE_MULTI_SESSION_CONTROLS") {
        void replay
          .run(
            mutationSenderContext(sender),
            request,
            () => adapter.openNativeEnablementAsync(),
            () => ({ kind: "temporarilyUnavailable" }),
          )
          .then((result) =>
            sendResponse({
              protocolVersion: 1,
              requestId: request.requestId,
              ok: true,
              result,
            }),
          );
        return true;
      }
      enhancements = request.payload.enhancements;
      if (enhancements.japaneseMenuFit) ensureTheme();
      const labels = new Map<IdentitySlotKey, SessionDisplayLabel>();
      for (const label of request.payload.labels)
        labels.set(
          label.identitySlotKey as IdentitySlotKey,
          label as SessionDisplayLabel,
        );
      void replay
        .run(
          mutationSenderContext(sender),
          request,
          () =>
            decorator.decorate(labels, request.payload.configurationRevision),
          () => undefined,
        )
        .then(() =>
          sendResponse({
            protocolVersion: 1,
            requestId: request.requestId,
            ok: true,
            appliedRevision: request.payload.configurationRevision,
          }),
        );
      return true;
    }
  };
}

if (typeof window !== "undefined") startConsoleContent();
