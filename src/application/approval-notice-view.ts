import type { ApprovalNotice, SignInReason } from "../domain/approval-notice";
import type { LifecycleLocale } from "./lifecycle-view-controller";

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

export const approvalNoticeCopy = (
  locale: LifecycleLocale,
): ApprovalNoticeCopy =>
  locale === "ja"
    ? {
        heading: "AWS へのサインインが必要です",
        pressed: "押した操作",
        profile: "プロファイル",
        role: "ロール",
        account: "アカウント",
        reasons: {
          "first-sign-in":
            "このブラウザーは、この IAM Identity Center にまだサインインしていません。",
          "not-kept":
            "サインインはメモリにだけ置き、ディスクには書きません。そのため、ブラウザーや拡張機能の再起動・再読み込み・更新で消えます。",
          required: "この操作を続けるには、AWS でのサインインが必要です。",
        },
        approve: "AWS で承認する",
        cancel: "やめる",
        invalid: "この拡張機能が開いた案内ではありません。",
      }
    : {
        heading: "Sign in to AWS to continue",
        pressed: "You pressed",
        profile: "Profile",
        role: "Role",
        account: "Account",
        reasons: {
          "first-sign-in":
            "This browser has not signed in to this IAM Identity Center yet.",
          "not-kept":
            "The sign-in is kept only in memory and never on disk, so a browser or extension restart, reload or update removes it.",
          required: "This action needs a sign-in on AWS to continue.",
        },
        approve: "Approve on AWS",
        cancel: "Cancel",
        invalid: "This is not a notice this extension opened.",
      };

export const renderApprovalNotice = (
  document: Document,
  notice: ApprovalNotice | null,
  locale: LifecycleLocale,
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
