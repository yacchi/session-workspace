import {
  consoleSessionKey,
  extractIdentitySlotKey,
  isConsoleUrl,
  type AdapterResult,
  type AwsSessionSnapshot,
  type IdentitySlotKey,
  type ObservedIdentity,
} from "../../domain/session";
import { parseConsoleSessionData } from "../../domain/console-switch";

export interface ConsoleElementStyle {
  setProperty(name: string, value: string): void;
  removeProperty(name: string): void;
}
export interface ConsoleElement {
  id?: string;
  textContent: string | null;
  href?: string;
  hidden?: boolean;
  isConnected?: boolean;
  parentElement?: ConsoleElement | null;
  style?: ConsoleElementStyle;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute?(name: string): void;
  querySelector(selector: string): ConsoleElement | null;
  querySelectorAll(selector: string): ArrayLike<ConsoleElement>;
  append(child: ConsoleElement): void;
  click?(): void;
  focus?(): void;
  scrollIntoView?(options?: ScrollIntoViewOptions): void;
  remove?(): void;
  contains(child: ConsoleElement): boolean;
  closest?(selector: string): ConsoleElement | null;
  getClientRects?(): ArrayLike<unknown>;
  ownerDocument?: {
    createElement(tag: string): ConsoleElement;
    defaultView?: {
      getComputedStyle(element: unknown): {
        display: string;
        visibility: string;
        opacity: string;
      };
    } | null;
  };
}
export type ExpiredCause = "expired" | "signed-out";
export interface ExpiredObservation {
  adapterVersion: 1;
  observedAt: number;
  identitySlotKey: ReturnType<typeof extractIdentitySlotKey> & string;
  cause: ExpiredCause;
}
export interface SignOutDialogEvidence {
  adapterVersion: 1;
  observedAt: number;
  identitySlotKey: ReturnType<typeof extractIdentitySlotKey> & string;
  accountId: string;
  roleName: string;
}
export interface ConsoleDocument {
  documentElement: ConsoleElement;
  querySelector(selector: string): ConsoleElement | null;
  querySelectorAll(selector: string): ArrayLike<ConsoleElement>;
  createElement(tag: string): ConsoleElement;
  location: Location;
}
const text = (element: ConsoleElement | null): string =>
  [...(element?.textContent ?? "")]
    .map((char) => {
      const code = char.charCodeAt(0);
      return code < 32 || code === 127 ? " " : char;
    })
    .join("")
    .trim()
    .slice(0, 200);
const attr = (element: ConsoleElement, name: string): string | null => {
  const value = element.getAttribute(name);
  return value ? text({ textContent: value } as ConsoleElement) : null;
};
const currentIdentityFrom = (
  document: ConsoleDocument,
): { key: IdentitySlotKey; identity: ObservedIdentity } | null => {
  const key = consoleSessionKey(document.location.href);
  if (key === null) return null;
  let data;
  try {
    data = parseConsoleSessionData(
      document
        .querySelector('meta[name="awsc-session-data"]')
        ?.getAttribute("content") ?? null,
    );
  } catch {
    return null;
  }
  if (!data.identified) return null;
  return {
    key,
    identity: {
      accountId: data.accountId,
      accountName: data.accountAlias,
      principal: data.sessionArn,
    },
  };
};

const identityFrom = (row: ConsoleElement): ObservedIdentity => {
  const value = text(row);
  const accountId =
    attr(row, "data-account-id") ?? value.match(/\b\d{12}\b/)?.[0] ?? null;
  const principal =
    attr(row, "data-principal") ??
    value.match(/(?:role|ロール)[\s:：]+([^\s,|]+)/i)?.[1] ??
    null;
  return {
    accountId,
    principal,
    accountName: attr(row, "data-account-name"),
  };
};
const visibleEnabled = (element: ConsoleElement): boolean => {
  if (
    element.isConnected === false ||
    element.hidden ||
    element.getAttribute("hidden") !== null ||
    element.getAttribute("aria-hidden") === "true" ||
    element.getAttribute("disabled") !== null ||
    element.getAttribute("aria-disabled") === "true"
  )
    return false;
  for (
    let ancestor = element.parentElement;
    ancestor;
    ancestor = ancestor.parentElement
  ) {
    const ancestorStyle =
      ancestor.ownerDocument?.defaultView?.getComputedStyle(ancestor);
    if (
      ancestor.hidden ||
      ancestor.getAttribute("hidden") !== null ||
      ancestor.getAttribute("aria-hidden") === "true" ||
      (ancestorStyle &&
        (ancestorStyle.display === "none" ||
          ancestorStyle.visibility === "hidden" ||
          ancestorStyle.visibility === "collapse" ||
          ancestorStyle.opacity === "0"))
    )
      return false;
  }
  const style = element.ownerDocument?.defaultView?.getComputedStyle(element);
  if (
    style &&
    (style.display === "none" ||
      style.visibility === "hidden" ||
      style.visibility === "collapse" ||
      style.opacity === "0")
  )
    return false;
  if (element.getClientRects && element.getClientRects().length === 0)
    return false;
  return true;
};
const accountMenuOpener = (
  document: ConsoleDocument,
): ConsoleElement | null => {
  const candidates: ConsoleElement[] = [];
  for (const selector of [
    "[data-testid='awsc-nav-account-menu-button']",
    "#awsc-nav-account-menu-button",
    "[aria-label='Account menu']",
    "[aria-label='アカウントメニュー']",
  ]) {
    const candidate = document.querySelector(selector);
    if (candidate && !candidates.includes(candidate))
      candidates.push(candidate);
  }
  if (candidates.length !== 1) return null;
  return candidates[0];
};
const explicitSignOut = (element: ConsoleElement): boolean => {
  const labels = [
    element.getAttribute("aria-label"),
    element.getAttribute("title"),
    element.textContent,
  ]
    .filter(Boolean)
    .map((label) => String(label).replace(/\s+/g, " ").trim());
  return labels.some((label) =>
    /^(?:sign out|sign out (?:this )?session|サインアウト|このセッションからサインアウト)$/i.test(
      label,
    ),
  );
};
const explicitEnable = (element: ConsoleElement): boolean => {
  const labels = [
    element.getAttribute("aria-label"),
    element.getAttribute("title"),
    element.textContent,
  ]
    .filter(Boolean)
    .map((label) => String(label).replace(/\s+/g, " ").trim());
  return labels.some((label) =>
    /^(?:enable multi-session|turn on multi-session(?: support)?|マルチセッションを有効(?:にする)?|マルチセッションをオン)$/i.test(
      label,
    ),
  );
};
const roleTail = (value: string): string =>
  value.trim().split("/").pop()?.replace(/\s+/g, " ") ?? "";
const enableControls = (document: ConsoleDocument): ConsoleElement[] => {
  const result: ConsoleElement[] = [];
  const candidates = document.querySelectorAll(
    "button,[role='button'],[role='menuitem']",
  );
  for (let index = 0; index < candidates.length; index++)
    if (explicitEnable(candidates[index]) && visibleEnabled(candidates[index]))
      result.push(candidates[index]);
  for (const selector of [
    "[aria-label='Turn on multi-session']",
    "[aria-label='Enable multi-session']",
    "[aria-label='マルチセッションをオン']",
    "[aria-label='マルチセッションを有効']",
  ]) {
    const control = document.querySelector(selector);
    if (control && visibleEnabled(control) && !result.includes(control))
      result.push(control);
  }
  return result;
};
export class ConsoleDomAdapter {
  constructor(private readonly document: ConsoleDocument) {}
  supported(): boolean {
    return isConsoleUrl(this.document.location.href);
  }
  multiSessionAddressed(): boolean {
    return Boolean(extractIdentitySlotKey(this.document.location.href));
  }
  observe(): AdapterResult<AwsSessionSnapshot> {
    if (!this.supported())
      return { kind: "unsupported", code: "UNSUPPORTED_HOST" };
    const self = currentIdentityFrom(this.document);
    if (self === null)
      return { kind: "unsupported", code: "SESSION_NOT_IDENTIFIED" };
    return {
      kind: "supported",
      value: {
        adapterVersion: 1,
        observedAt: Date.now(),
        current: {
          slotKey: self.key,
          identity: self.identity,
          isCurrent: true,
          expiresAt: null,
        },
        otherSessions: [],
        awsReportedSessionCount: null,
        canAddIdentity: null,
        multiSessionState: "unknown",
        enumerated: false,
        diagnostics: [],
      },
    };
  }
  observeExpired(): AdapterResult<ExpiredObservation | null> {
    if (!this.supported())
      return { kind: "unsupported", code: "UNSUPPORTED_HOST" };
    const dialogs = this.document.querySelectorAll("[role='dialog']");
    const matches: { dialog: ConsoleElement; cause: ExpiredCause }[] = [];
    for (let index = 0; index < dialogs.length; index++) {
      const dialog = dialogs[index];
      if (!visibleEnabled(dialog)) continue;
      const value = text(dialog);
      if (
        /(?:session (?:has )?expired|expired session|セッション.*期限切れ|セッション.*有効期限)/i.test(
          value,
        ) &&
        /(?:sign in|active sessions?|サインイン|アクティブなセッション)/i.test(
          value,
        )
      )
        matches.push({ dialog, cause: "expired" });
      else if (
        /(?:you['\u2019]ve signed out of|サインアウトされました)/i.test(
          value,
        ) &&
        /(?:sign in again|もう一度サインイン)/i.test(value)
      )
        matches.push({ dialog, cause: "signed-out" });
    }
    if (matches.length > 1)
      return { kind: "unsupported", code: "AMBIGUOUS_SESSION" };
    const identitySlotKey = extractIdentitySlotKey(this.document.location.href);
    return {
      kind: "supported",
      value:
        matches.length === 1 && identitySlotKey
          ? {
              adapterVersion: 1,
              observedAt: Date.now(),
              identitySlotKey,
              cause: matches[0].cause,
            }
          : null,
    };
  }

  async openSignOutDialog(input: {
    identitySlotKey: string;
    accountId: string;
    roleName: string;
  }): Promise<AdapterResult<SignOutDialogEvidence>> {
    if (!this.supported())
      return { kind: "unsupported", code: "UNSUPPORTED_HOST" };
    if (!/^\d{12}$/.test(input.accountId) || !roleTail(input.roleName))
      return { kind: "unsupported", code: "AMBIGUOUS_SESSION" };
    const before = this.document.querySelector(
      "#awsc-account-menu-other-session-content",
    );
    const opener = accountMenuOpener(this.document);
    if (!opener || !visibleEnabled(opener) || !opener.click)
      return { kind: "unsupported", code: "NATIVE_CONTROL_UNAVAILABLE" };
    opener.click();
    const mountDeadline = Date.now() + 2_000;
    let container: ConsoleElement | null = null;
    while (Date.now() <= mountDeadline) {
      const candidate = this.document.querySelector(
        "#awsc-account-menu-other-session-content",
      );
      if (candidate && candidate !== before && visibleEnabled(candidate)) {
        container = candidate;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    if (!container) return { kind: "temporarilyUnavailable" };
    const matches: Array<{
      row: ConsoleElement;
      control: ConsoleElement;
      identity: ObservedIdentity;
    }> = [];
    const links = container.querySelectorAll("a[href]");
    for (let index = 0; index < links.length; index++) {
      const link = links[index];
      const href = link.href ?? link.getAttribute("href");
      if (!href || extractIdentitySlotKey(href) !== input.identitySlotKey)
        continue;
      const adjacent =
        link.closest?.(
          "[data-testid^='awsc-account-menu-other-session'],li,[role='menuitem']",
        ) ?? null;
      if (
        !adjacent ||
        !visibleEnabled(link) ||
        !visibleEnabled(adjacent) ||
        !container.contains(link)
      )
        continue;
      const identity = identityFrom(link);
      const controls = adjacent.querySelectorAll("button");
      for (
        let controlIndex = 0;
        controlIndex < controls.length;
        controlIndex++
      ) {
        const control = controls[controlIndex];
        if (
          explicitSignOut(control) &&
          visibleEnabled(control) &&
          adjacent.contains(control)
        )
          matches.push({ row: link, control, identity });
      }
    }
    if (matches.length !== 1)
      return {
        kind: "unsupported",
        code:
          matches.length > 1
            ? "AMBIGUOUS_SESSION"
            : "NATIVE_CONTROL_UNAVAILABLE",
      };
    const match = matches[0];
    if (
      !visibleEnabled(container) ||
      !visibleEnabled(match.row) ||
      !visibleEnabled(match.control) ||
      !container.contains(match.row) ||
      match.identity.accountId !== input.accountId ||
      roleTail(match.identity.principal ?? "") !== roleTail(input.roleName)
    )
      return { kind: "unsupported", code: "AMBIGUOUS_SESSION" };
    match.control.click?.();

    const deadline = Date.now() + 2_000;
    while (Date.now() <= deadline) {
      const dialogs = this.document.querySelectorAll("[role='dialog']");
      const matchingDialogs: ConsoleElement[] = [];
      for (let index = 0; index < dialogs.length; index++) {
        const dialog = dialogs[index];
        const value = text(dialog);
        if (
          visibleEnabled(dialog) &&
          value.includes(input.accountId) &&
          value.includes(roleTail(input.roleName)) &&
          /(?:sign out|サインアウト)/i.test(value)
        )
          matchingDialogs.push(dialog);
      }
      if (matchingDialogs.length === 1)
        return {
          kind: "supported",
          value: {
            adapterVersion: 1,
            observedAt: Date.now(),
            identitySlotKey:
              input.identitySlotKey as SignOutDialogEvidence["identitySlotKey"],
            accountId: input.accountId,
            roleName: input.roleName,
          },
        };
      if (matchingDialogs.length > 1)
        return { kind: "unsupported", code: "AMBIGUOUS_SESSION" };
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    return { kind: "temporarilyUnavailable" };
  }

  async openNativeEnablementAsync(): Promise<AdapterResult<true>> {
    if (!this.supported())
      return { kind: "unsupported", code: "UNSUPPORTED_HOST" };
    const before =
      this.document.querySelector("#awsc-account-menu") ??
      this.document.querySelector("[role='menu']");
    const opener = accountMenuOpener(this.document);
    if (!opener || !visibleEnabled(opener) || !opener.click)
      return { kind: "temporarilyUnavailable" };
    opener.click();
    const deadline = Date.now() + 2_000;
    while (Date.now() <= deadline) {
      const mounted =
        this.document.querySelector("#awsc-account-menu") ??
        this.document.querySelector("[role='menu']");
      if (!mounted || mounted === before || !visibleEnabled(mounted)) {
        await new Promise((resolve) => setTimeout(resolve, 25));
        continue;
      }
      const controls = enableControls(this.document);
      if (controls.length > 1)
        return { kind: "unsupported", code: "AMBIGUOUS_SESSION" };
      if (controls.length === 1) {
        if (!visibleEnabled(controls[0]) || !mounted.contains(controls[0]))
          return { kind: "unsupported", code: "NATIVE_CONTROL_UNAVAILABLE" };
        controls[0].scrollIntoView?.({ block: "center" });
        controls[0].focus?.();
        controls[0].setAttribute("data-arw-guided-focus", "true");
        return { kind: "supported", value: true };
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    return { kind: "temporarilyUnavailable" };
  }

  openNativeEnablement(): AdapterResult<true> {
    if (!this.supported())
      return { kind: "unsupported", code: "UNSUPPORTED_HOST" };
    const before =
      this.document.querySelector("#awsc-account-menu") ??
      this.document.querySelector("[role='menu']");
    const opener = accountMenuOpener(this.document);
    if (!opener || !visibleEnabled(opener) || !opener.click)
      return { kind: "unsupported", code: "NATIVE_CONTROL_UNAVAILABLE" };
    opener.click();
    const mounted =
      this.document.querySelector("#awsc-account-menu") ??
      this.document.querySelector("[role='menu']");
    if (!mounted || mounted === before || !visibleEnabled(mounted))
      return { kind: "temporarilyUnavailable" };
    const controls = enableControls(this.document);
    if (controls.length !== 1)
      return {
        kind: "unsupported",
        code:
          controls.length > 1
            ? "AMBIGUOUS_SESSION"
            : "NATIVE_CONTROL_UNAVAILABLE",
      };
    if (!visibleEnabled(controls[0]) || !mounted.contains(controls[0]))
      return { kind: "unsupported", code: "NATIVE_CONTROL_UNAVAILABLE" };
    controls[0].scrollIntoView?.({ block: "center" });
    controls[0].focus?.();
    controls[0].setAttribute("data-arw-guided-focus", "true");
    return { kind: "supported", value: true };
  }
}
