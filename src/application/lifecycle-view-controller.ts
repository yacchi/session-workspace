import { isIssueDeclineCode } from "../domain/lifecycle";
import type { Locale } from "../domain/locale";
import type { SessionInstanceRef } from "../domain/session";
import {
  sessionViewLabelOf,
  type LifecycleActionViewRow,
  type RecoveryViewRow,
  type SessionViewCommand,
  type SessionViewCommandKind,
  type SessionViewPayload,
  type SessionViewRequest,
  type SessionViewRow,
} from "../shared/session-view-messages";
import { lifecycleCopyEn, type LifecycleCopy } from "../locales/en/lifecycle";
import { lifecycleCopyJa } from "../locales/ja/lifecycle";
import { lifecycleCopyZhCN } from "../locales/zh-CN/lifecycle";
import { lifecycleCopyZhTW } from "../locales/zh-TW/lifecycle";
import { lifecycleCopyKo } from "../locales/ko/lifecycle";
import { lifecycleCopyDe } from "../locales/de/lifecycle";
import { lifecycleCopyFr } from "../locales/fr/lifecycle";
import { lifecycleCopyEs } from "../locales/es/lifecycle";
import { lifecycleCopyPtBR } from "../locales/pt-BR/lifecycle";

export type LifecycleViewState =
  | { kind: "loading"; token: number }
  | { kind: "success"; token: number; view: SessionViewPayload }
  | { kind: "empty"; token: number }
  | { kind: "failure"; token: number };

export const reduceLifecycleView = (
  current: LifecycleViewState,
  token: number,
  view: SessionViewPayload | null,
): LifecycleViewState => {
  if (current.token !== token) return current;
  if (!view || view.refusal !== null) return { kind: "failure", token };
  if (!view.rows.length) return { kind: "empty", token };
  return { kind: "success", token, view };
};

export interface LifecycleActionRequest {
  command: SessionViewCommand;
  target: SessionInstanceRef;
  source: SessionInstanceRef | null;
}

const LIFECYCLE_COPY: Record<Locale, LifecycleCopy> = {
  en: lifecycleCopyEn,
  ja: lifecycleCopyJa,
  "zh-CN": lifecycleCopyZhCN,
  "zh-TW": lifecycleCopyZhTW,
  ko: lifecycleCopyKo,
  de: lifecycleCopyDe,
  fr: lifecycleCopyFr,
  es: lifecycleCopyEs,
  "pt-BR": lifecycleCopyPtBR,
};

export const lifecycleCopy = (locale: Locale): LifecycleCopy =>
  LIFECYCLE_COPY[locale];

const actionFamilyOf = (kind: SessionViewCommandKind): "signOut" | "resume" =>
  kind === "START_SIGN_OUT" ? "signOut" : "resume";

export const lifecycleActionLine = (
  action: LifecycleActionViewRow,
  locale: Locale,
): string => {
  const copy = lifecycleCopy(locale);
  const said = copy.acting[actionFamilyOf(action.kind)][action.state];
  if (action.state !== "failed") return said;
  const retry = action.retry ? copy.actingRetry : copy.actingNoRetry;
  if (
    isIssueDeclineCode(action.failureCode) &&
    action.failureCode !== "ISSUE_DECLINED"
  )
    return `${said} ${copy.issueDeclineReason[action.failureCode]} ${retry}`;
  return `${said} ${retry}`;
};

export const issueDeclineLine = (
  rows: readonly Pick<SessionViewRow, "rowId" | "status">[],
  actions: readonly LifecycleActionViewRow[],
  locale: Locale,
): string | null => {
  const copy = lifecycleCopy(locale);
  const action = actions.find(
    (candidate) =>
      candidate.kind === "RETURN_TO_WORKING_ROLE" &&
      candidate.state === "failed" &&
      isIssueDeclineCode(candidate.failureCode) &&
      rows.some(
        (row) =>
          row.rowId === candidate.targetRowId && row.status === "expired",
      ),
  );
  if (!action || !isIssueDeclineCode(action.failureCode)) return null;
  const said = copy.acting.resume.failed;
  if (action.failureCode === "ISSUE_DECLINED")
    return `${said} ${copy.issueDeclineSettingsHint}`;
  return `${said} ${copy.issueDeclineReason[action.failureCode]}`;
};

export type LifecyclePressOutcome =
  | "refused"
  | "manual"
  | "completed"
  | "accepted";

export const pressLifecycleAction = async (input: {
  send: (
    payload: Extract<
      SessionViewRequest,
      { type: "RUN_SESSION_VIEW_COMMAND" }
    >["payload"],
  ) => Promise<SessionViewPayload>;
  request: LifecycleActionRequest;
  reload: () => Promise<unknown>;
}): Promise<LifecyclePressOutcome> => {
  const inFlight = input.send({
    actionId: input.request.command.actionId,
    kind: input.request.command.kind,
    target: input.request.target,
    source: input.request.source,
  });
  void inFlight.catch(() => undefined);
  await input.reload().catch(() => undefined);
  try {
    const result = await inFlight;
    if (result.refusal !== null) return "refused";
    if (result.operation?.state === "manual_fallback") return "manual";
    if (result.operation?.state === "confirmed") return "completed";
    return "accepted";
  } catch {
    return "refused";
  }
};

export const withoutSpentSignOut = (
  rows: ReadonlyArray<SessionViewRow>,
  actions: ReadonlyArray<LifecycleActionViewRow>,
): SessionViewRow[] => {
  const spent = actions.filter(
    (action) =>
      action.kind === "START_SIGN_OUT" &&
      (action.state === "pending" ||
        action.state === "awaiting-sign-in" ||
        action.state === "completed"),
  );
  return rows.map((row) =>
    spent.some(
      (action) =>
        action.target.identitySlotKey === row.instance.identitySlotKey &&
        action.target.activationEpoch === row.instance.activationEpoch,
    )
      ? {
          ...row,
          commands: row.commands.filter(
            (command) => command.kind !== "START_SIGN_OUT",
          ),
        }
      : row,
  );
};

export const lifecyclePressLine = (
  outcome: LifecyclePressOutcome,
  action: LifecycleActionViewRow | undefined,
  locale: Locale,
  kind: SessionViewCommandKind,
): { text: string; alert: boolean } | null => {
  const copy = lifecycleCopy(locale);
  if (outcome === "refused") return { text: copy.failure, alert: true };
  if (outcome === "completed")
    return { text: copy.acting[actionFamilyOf(kind)].completed, alert: false };
  if (
    outcome === "manual" &&
    !(action?.kind === "START_SIGN_OUT" && action.state === "failed")
  )
    return { text: copy.manual, alert: false };
  if (!action) return null;
  return {
    text: lifecycleActionLine(action, locale),
    alert: action.state === "failed",
  };
};

export const lifecycleChoices = (
  row: SessionViewRow,
  recoveries: ReadonlyArray<RecoveryViewRow>,
  locale: Locale,
): Array<{ request: LifecycleActionRequest; label: string }> => {
  const copy = lifecycleCopy(locale);
  const labelOf = (command: SessionViewCommand): string => {
    if (command.kind === "START_SIGN_OUT") return copy.signOut;
    if (command.kind === "START_HARD_REACTIVATION") return copy.reactivate;
    if (command.kind === "RETURN_TO_WORKING_ROLE") return copy.returnToWorking;
    if (command.kind === "SHOW_MANUAL_RECOVERY") return copy.showManual;
    return copy.confirmDifferent;
  };
  return [
    ...row.commands.map((command) => ({
      request: { command, target: row.instance, source: row.parent },
      label: labelOf(command),
    })),
    ...recoveries
      .filter((recovery) => recovery.targetRowId === row.rowId)
      .flatMap((recovery) =>
        recovery.commands.map((command) => ({
          request: {
            command,
            target: recovery.target,
            source: null,
          },
          label: labelOf(command),
        })),
      ),
  ];
};

export const renderLifecycleView = (input: {
  document: Pick<Document, "createElement">;
  section: HTMLElement;
  status: HTMLElement;
  body: HTMLElement;
  state: LifecycleViewState;
  locale: Locale;
  onAction: (request: LifecycleActionRequest) => void;
  focusRowId?: string | null;
}): void => {
  const copy = lifecycleCopy(input.locale);
  const documentWithLocale = input.document as unknown as {
    documentElement?: { lang: string };
  };
  if (documentWithLocale.documentElement)
    documentWithLocale.documentElement.lang = input.locale;
  input.body.replaceChildren();
  input.status.setAttribute("role", "status");
  input.section.dataset.lifecycleState = input.state.kind;
  if (input.state.kind === "loading") {
    input.status.textContent = copy.loading;
    return;
  }
  if (input.state.kind === "failure") {
    input.status.textContent = copy.failure;
    input.status.setAttribute("role", "alert");
    return;
  }
  if (input.state.kind === "empty") {
    input.status.textContent = copy.empty;
    return;
  }
  input.status.textContent = copy.success;
  const { rows, recoveries, actions } = input.state.view;
  for (const row of rows) {
    const card = input.document.createElement("article");
    card.dataset.rowId = row.rowId;
    const label = sessionViewLabelOf(row);
    const heading = input.document.createElement("h3");
    heading.textContent = label.slice(0, 120);
    card.append(heading);
    const detail = input.document.createElement("p");
    const stateLabel = copy[row.status];
    detail.textContent = copy.stateLine(stateLabel);
    card.append(detail);
    for (const action of actions)
      if (action.targetRowId === row.rowId) {
        const line = input.document.createElement("p");
        line.dataset.lifecycleAction = action.state;
        line.textContent = lifecycleActionLine(action, input.locale);
        card.append(line);
      }
    const mine = recoveries.filter(
      (recovery) => recovery.targetRowId === row.rowId,
    );
    for (const recovery of mine) {
      if (recovery.state !== "manual_fallback") continue;
      const safety = input.document.createElement("p");
      safety.textContent = recovery.commands.some(
        (command) => command.kind === "CONFIRM_DIFFERENT_SLOT_RECOVERY",
      )
        ? copy.different
        : copy.manual;
      card.append(safety);
    }
    const controls = input.document.createElement("div");
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", copy.actionsFor(label.slice(0, 120)));
    for (const choice of lifecycleChoices(row, recoveries, input.locale)) {
      const button = input.document.createElement("button");
      button.type = "button";
      button.textContent = choice.label;
      button.dataset.lifecycleCommand = choice.request.command.kind;
      button.dataset.rowId = row.rowId;
      button.setAttribute(
        "aria-label",
        `${choice.label}: ${label.slice(0, 120)}`,
      );
      button.addEventListener("click", () => input.onAction(choice.request));
      controls.append(button);
    }
    card.append(controls);
    input.body.append(card);
  }
  if (input.focusRowId) {
    const buttons = input.body.querySelectorAll<HTMLButtonElement>(
      "button[data-row-id]",
    );
    for (let index = 0; index < buttons.length; index++) {
      const button = buttons[index];
      if (button.dataset.rowId === input.focusRowId) {
        button.focus();
        break;
      }
    }
  }
};
