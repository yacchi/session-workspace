import type { IdentitySlotKey } from "../../domain/session";
import {
  validateSwitchRoleContentRequest,
  validateWorkerSender,
  type SwitchRoleContentResponse,
} from "../../shared/messages";
import { validateExactRecoverySubmitRequest } from "../../shared/lifecycle-messages";
import {
  validateAuthorizeAutomaticRenewalResponse,
  validatePrepareAutomaticRenewalRequest,
  type PrepareAutomaticRenewalResponse,
} from "../../shared/renewal-messages";
import {
  SwitchRoleDomAdapter,
  type SwitchRoleDocument,
  type SwitchRolePreparation,
  type SwitchRolePreparationResult,
} from "./switch-role-dom-adapter";
import {
  BoundedExpiringSet,
  BoundedMutationReplay,
  mutationSenderContext,
} from "../../shared/mutation-replay";
import { lazyInjectedTheme } from "../injected-theme";

const bounded = (value: string, limit = 160): string =>
  [...value]
    .map((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127 ? " " : character;
    })
    .join("")
    .trim()
    .slice(0, limit);

const renderGuidance = (
  document: Document,
  payload: {
    sourceProfileName: string | null;
    accountRef: string;
    roleName: string;
    locale: "en" | "ja";
  },
  result:
    | Extract<SwitchRolePreparationResult, { kind: "prepared" }>
    | { kind: "manual_fallback"; code: string; field?: string },
): void => {
  const existing = document.querySelector(
    "[data-arw-switch-role-guidance='1']",
  );
  const guidance =
    existing instanceof HTMLElement ? existing : document.createElement("div");
  guidance.id = "arw-switch-role-guidance";
  guidance.setAttribute("data-arw-switch-role-guidance", "1");
  guidance.dataset.arwState =
    result.kind === "prepared" ? "prepared" : "manual-fallback";
  guidance.setAttribute(
    "role",
    result.kind === "prepared" ? "status" : "alert",
  );
  guidance.setAttribute("aria-live", "polite");
  guidance.className = "arw-switch-role-guidance";
  const source =
    payload.sourceProfileName === null
      ? ""
      : payload.locale === "ja"
        ? `想定している Source: ${bounded(payload.sourceProfileName, 120)}。`
        : `Expected source: ${bounded(payload.sourceProfileName, 120)}. `;
  const expected =
    payload.locale === "ja"
      ? `${source}アカウント: ${bounded(payload.accountRef)}。IAM ロール: ${bounded(payload.roleName)}。`
      : `${source}Account: ${bounded(payload.accountRef)}. IAM role: ${bounded(payload.roleName)}.`;
  const where =
    result.kind === "prepared" || !result.field
      ? ""
      : payload.locale === "ja"
        ? `見つからなかった項目: ${result.field}。`
        : `Field involved: ${result.field}. `;
  guidance.textContent =
    payload.locale === "ja"
      ? result.kind === "prepared"
        ? `認可は AWS が実行します。${expected} AWS の標準フォームを確認して送信してください。`
        : `ARW は標準フォームを安全に準備できませんでした (${result.code})。${where}${expected} AWS で手動で完了してください。`
      : result.kind === "prepared"
        ? `AWS performs authorization. ${expected} Review the native form and submit it in AWS.`
        : `ARW could not safely complete the native form (${result.code}). ${where}${expected} Complete it manually in AWS.`;
  if (!existing) (document.body ?? document.documentElement).prepend(guidance);
};

const reportPreparation = (
  transitionId: string,
  result: SwitchRolePreparationResult,
  adapter: SwitchRoleDomAdapter,
): void => {
  try {
    void chrome.runtime
      .sendMessage({
        protocolVersion: 1,
        requestId: crypto.randomUUID(),
        type: "SWITCH_ROLE_CONTENT_DIAGNOSTIC",
        payload: {
          transitionId,
          code:
            result.kind === "prepared"
              ? "SWITCH_ROLE_CONTENT_PREPARED"
              : "SWITCH_ROLE_CONTENT_REFUSED",
          failureCode: result.kind === "prepared" ? null : result.code,
          field: result.kind === "prepared" ? null : (result.field ?? null),
          formFound: adapter.formElement() !== null,
        },
      })
      .catch(() => undefined);
  } catch {
    return;
  }
};

export function startSwitchRoleContent(
  document: Document = window.document,
): void {
  const adapter = new SwitchRoleDomAdapter(
    document as unknown as SwitchRoleDocument,
  );
  if (!adapter.supported()) return;
  const ensureTheme = lazyInjectedTheme(document);
  let activePreparation: SwitchRolePreparation | null = null;
  let activeSourceProfileName: string | null = null;
  const replay = new BoundedMutationReplay();
  const consumedRecoveryOperations = new BoundedExpiringSet(5 * 60 * 1000);

  document.addEventListener(
    "submit",
    (event) => {
      if (!activePreparation || !adapter.isSubmissionTarget(event.target))
        return;
      const preparation = activePreparation;
      const sourceProfileName = activeSourceProfileName;
      activePreparation = null;
      activeSourceProfileName = null;
      const result = adapter.verifySubmission(preparation);
      ensureTheme();
      renderGuidance(
        document,
        {
          sourceProfileName,
          accountRef: preparation.accountRef,
          roleName: preparation.roleName,
          locale: preparation.locale ?? "en",
        },
        result,
      );
      const requestId = crypto.randomUUID();
      void chrome.runtime.sendMessage({
        protocolVersion: 1,
        requestId,
        type: "SWITCH_ROLE_SUBMIT_EVIDENCE",
        payload:
          result.kind === "prepared"
            ? {
                transitionId: preparation.transitionId,
                valid: true,
                sourceIdentitySlotKey: result.sourceIdentitySlotKey,
                failureCode: null,
              }
            : {
                transitionId: preparation.transitionId,
                valid: false,
                sourceIdentitySlotKey: null,
                failureCode: result.code,
              },
      });
    },
    true,
  );

  chrome.runtime.onMessage.addListener(
    (message: unknown, sender, sendResponse) => {
      const automatic = validatePrepareAutomaticRenewalRequest(message);
      if (automatic && validateWorkerSender(sender)) {
        const input: SwitchRolePreparation = {
          transitionId: automatic.payload.preparation.transitionId,
          sourceIdentitySlotKey: automatic.payload.preparation
            .sourceIdentitySlotKey as IdentitySlotKey,
          sourceAccountRef: automatic.payload.preparation.sourceAccountRef,
          sourceRoleName: automatic.payload.preparation.sourceRoleName,
          accountRef: automatic.payload.preparation.accountRef,
          roleName: automatic.payload.preparation.roleName,
          displayName: automatic.payload.preparation.displayName,
          color: automatic.payload.preparation.color,
          locale: automatic.payload.preparation.locale,
        };
        void replay
          .run<PrepareAutomaticRenewalResponse>(
            mutationSenderContext(sender),
            automatic,
            async () => {
              const prepared = adapter.prepare(input);
              if (prepared.kind !== "prepared")
                return {
                  protocolVersion: 1,
                  requestId: automatic.requestId,
                  ok: false,
                  code: "FORM_INCOMPATIBLE",
                };
              const requestId = crypto.randomUUID();
              const raw: unknown = await chrome.runtime.sendMessage({
                protocolVersion: 1,
                requestId,
                type: "AUTHORIZE_AUTOMATIC_RENEWAL",
                payload: { authorization: automatic.payload.authorization },
              });
              const authorized = validateAuthorizeAutomaticRenewalResponse(
                raw,
                requestId,
              );
              if (!authorized?.ok || authorized.submittedAt === null)
                return {
                  protocolVersion: 1,
                  requestId: automatic.requestId,
                  ok: false,
                  code: "AUTHORIZATION_REJECTED",
                };
              const submitted = adapter.submitExactRecovery(
                input,
                authorized.submittedAt,
              );
              return submitted.kind === "submitted"
                ? {
                    protocolVersion: 1,
                    requestId: automatic.requestId,
                    ok: true,
                    submittedAt: submitted.submittedAt,
                  }
                : {
                    protocolVersion: 1,
                    requestId: automatic.requestId,
                    ok: false,
                    code: "FORM_INCOMPATIBLE",
                  };
            },
            () => ({
              protocolVersion: 1,
              requestId: automatic.requestId,
              ok: false,
              code: "AUTHORIZATION_REJECTED",
            }),
          )
          .then(sendResponse);
        return true;
      }
      const recovery = validateExactRecoverySubmitRequest(message);
      if (recovery && validateWorkerSender(sender)) {
        void replay
          .run(
            mutationSenderContext(sender),
            recovery,
            () => {
              if (
                !consumedRecoveryOperations.consume(
                  recovery.payload.operationId,
                )
              )
                return {
                  protocolVersion: 1,
                  requestId: recovery.requestId,
                  ok: false,
                  code: "FORM_STALE" as const,
                };
              const input: SwitchRolePreparation = {
                transitionId: recovery.payload.operationId,
                sourceIdentitySlotKey: recovery.payload
                  .sourceIdentitySlotKey as IdentitySlotKey,
                accountRef: recovery.payload.accountRef,
                roleName: recovery.payload.roleName,
                displayName: recovery.payload.displayName,
                color: recovery.payload.color,
                sourceAccountRef: recovery.payload.sourceAccountRef,
                sourceRoleName: recovery.payload.sourceRoleName,
                locale: recovery.payload.locale,
              };
              const prepared = adapter.prepare(input);
              const result =
                prepared.kind === "prepared"
                  ? adapter.submitExactRecovery(
                      input,
                      recovery.payload.evidenceObservedAt,
                    )
                  : prepared;
              ensureTheme();
              renderGuidance(
                document,
                {
                  sourceProfileName:
                    recovery.payload.locale === "ja"
                      ? "設定済みの Source"
                      : "configured source",
                  accountRef: recovery.payload.accountRef,
                  roleName: recovery.payload.roleName,
                  locale: recovery.payload.locale,
                },
                result.kind === "submitted"
                  ? {
                      kind: "prepared",
                      sourceIdentitySlotKey: result.sourceIdentitySlotKey,
                      displayFilled: recovery.payload.displayName !== null,
                      colorFilled: recovery.payload.color !== null,
                    }
                  : result,
              );
              return result.kind === "submitted"
                ? {
                    protocolVersion: 1,
                    requestId: recovery.requestId,
                    ok: true,
                    submittedAt: result.submittedAt,
                  }
                : {
                    protocolVersion: 1,
                    requestId: recovery.requestId,
                    ok: false,
                    code: result.code,
                  };
            },
            () => ({
              protocolVersion: 1,
              requestId: recovery.requestId,
              ok: false,
              code: "FORM_STALE" as const,
            }),
          )
          .then(sendResponse);
        return true;
      }
      const request = validateSwitchRoleContentRequest(message);
      if (!request || !validateWorkerSender(sender)) return false;
      const preparation: SwitchRolePreparation = {
        transitionId: request.payload.transitionId,
        sourceIdentitySlotKey: request.payload
          .sourceIdentitySlotKey as IdentitySlotKey | null,
        sourceAccountRef: request.payload.sourceAccountRef,
        sourceRoleName: request.payload.sourceRoleName,
        accountRef: request.payload.accountRef,
        roleName: request.payload.roleName,
        displayName: request.payload.displayName,
        color: request.payload.color,
      };
      preparation.locale = request.payload.locale;
      void replay
        .run<SwitchRoleContentResponse>(
          mutationSenderContext(sender),
          request,
          () => {
            const result = adapter.prepare(preparation);
            activePreparation = result.kind === "prepared" ? preparation : null;
            activeSourceProfileName =
              result.kind === "prepared" &&
              request.payload.sourceProfileName !== null
                ? bounded(request.payload.sourceProfileName, 120)
                : null;
            reportPreparation(preparation.transitionId, result, adapter);
            ensureTheme();
            renderGuidance(document, request.payload, result);
            const response: SwitchRoleContentResponse =
              result.kind === "prepared"
                ? {
                    protocolVersion: 1,
                    requestId: request.requestId,
                    ok: true,
                    result,
                  }
                : {
                    protocolVersion: 1,
                    requestId: request.requestId,
                    ok: true,
                    result: { kind: "manual_fallback", code: result.code },
                  };
            return response;
          },
          () => ({
            protocolVersion: 1,
            requestId: request.requestId,
            ok: false,
            code: "FORM_STALE" as const,
          }),
        )
        .then(sendResponse);
      return true;
    },
  );
}

if (typeof window !== "undefined") startSwitchRoleContent();
