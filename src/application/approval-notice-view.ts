import type { ApprovalNotice, SignInReason } from "../domain/approval-notice";
import type { Locale } from "../domain/locale";
import { approvalNoticeCopyEn } from "../locales/en/approval-notice";
import { approvalNoticeCopyJa } from "../locales/ja/approval-notice";
import { approvalNoticeCopyZhCN } from "../locales/zh-CN/approval-notice";
import { approvalNoticeCopyZhTW } from "../locales/zh-TW/approval-notice";
import { approvalNoticeCopyKo } from "../locales/ko/approval-notice";
import { approvalNoticeCopyDe } from "../locales/de/approval-notice";
import { approvalNoticeCopyFr } from "../locales/fr/approval-notice";
import { approvalNoticeCopyEs } from "../locales/es/approval-notice";
import { approvalNoticeCopyPtBR } from "../locales/pt-BR/approval-notice";

export interface ApprovalNoticeCopy {
  heading: string;
  pressed: string;
  profile: string;
  role: string;
  account: string;
  reasons: Record<SignInReason, string>;
  approve: string;
  cancel: string;
  invalid: string;
}

export interface ApprovalNoticeActions {
  approve(url: string): void;
  cancel(): void;
}

const APPROVAL_NOTICE_COPY: Record<Locale, ApprovalNoticeCopy> = {
  en: approvalNoticeCopyEn,
  ja: approvalNoticeCopyJa,
  "zh-CN": approvalNoticeCopyZhCN,
  "zh-TW": approvalNoticeCopyZhTW,
  ko: approvalNoticeCopyKo,
  de: approvalNoticeCopyDe,
  fr: approvalNoticeCopyFr,
  es: approvalNoticeCopyEs,
  "pt-BR": approvalNoticeCopyPtBR,
};

export const approvalNoticeCopy = (locale: Locale): ApprovalNoticeCopy =>
  APPROVAL_NOTICE_COPY[locale];

export const renderApprovalNotice = (
  document: Document,
  notice: ApprovalNotice | null,
  locale: Locale,
  actions: ApprovalNoticeActions,
): HTMLElement => {
  const copy = approvalNoticeCopy(locale);

  const root = document.createElement("div");
  root.className = "notice";

  const cancel = document.createElement("button");
  cancel.id = "notice-cancel";
  cancel.type = "button";
  cancel.textContent = copy.cancel;
  cancel.addEventListener("click", () => actions.cancel());

  const actionRow = document.createElement("div");
  actionRow.className = "notice-actions";

  if (notice === null) {
    const invalid = document.createElement("p");
    invalid.textContent = copy.invalid;
    actionRow.append(cancel);
    root.append(invalid, actionRow);
    return root;
  }

  const heading = document.createElement("h1");
  heading.textContent = copy.heading;

  const target = document.createElement("div");
  target.className = "notice-target";
  const pressed = document.createElement("p");
  pressed.textContent = copy.pressed;
  target.append(
    pressed,
    fieldRow(document, copy.profile, notice.target.profileName),
  );
  if (notice.target.roleName !== null)
    target.append(fieldRow(document, copy.role, notice.target.roleName));
  if (notice.target.account !== null)
    target.append(fieldRow(document, copy.account, notice.target.account));

  const reason = document.createElement("p");
  reason.className = "notice-reason";
  reason.textContent = copy.reasons[notice.reason];

  const approve = document.createElement("button");
  approve.id = "notice-approve";
  approve.type = "button";
  approve.textContent = copy.approve;
  approve.addEventListener("click", () => actions.approve(notice.authorizeUrl));

  actionRow.append(approve, cancel);
  root.append(heading, target, reason, actionRow);
  return root;
};

const fieldRow = (
  document: Document,
  label: string,
  value: string,
): HTMLElement => {
  const row = document.createElement("p");
  const labelNode = document.createElement("span");
  labelNode.textContent = label;
  const valueNode = document.createElement("span");
  valueNode.textContent = value;
  row.append(labelNode, valueNode);
  return row;
};
