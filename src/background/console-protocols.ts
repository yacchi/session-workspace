import { networkDeadline } from "../domain/network-deadline";
import type { ConsoleSwitchDispatch } from "../application/elevation-coordinator";
import {
  prismSwitchBody,
  prismSwitchUrl,
  PRISM_SWITCH_HEADERS,
  readPrismSwitchAnswer,
} from "../domain/console-switch";
import {
  CONSOLE_DESTINATION_HOME_NOTE,
  planConsoleNavigation,
} from "../domain/console-navigation";
import {
  differentiatorOf,
  extractIdentitySlotKey,
  type IdentitySlotKey,
} from "../domain/session";
import { buildSessionSignOutUrl } from "../domain/console-enhancements";
import type { ConsoleSwitchPayload } from "../shared/messages";
import type { PendingTransitionFailureCode } from "../domain/transition";
import { readCappedJson } from "../infrastructure/capped-response";

type Recording = {
  note(code: string, tabId: number, level?: "error" | "info"): void;
};

export type PrismConsoleHost = Recording & {
  measureSwitch(tabId: number, destination: string): Promise<void>;
};

export type ConsoleLeaveResult =
  | { ok: true; leftAt: number }
  | { ok: false; code: PendingTransitionFailureCode };

export type PrismTabPage = { slotKey: IdentitySlotKey | null; url: string };

export const BLANK_TAB_URL = "about:blank";

const CONSOLE_RENEWAL_REDIRECT = "https://console.aws.amazon.com/console/home";

export class PrismConsoleSessions {
  constructor(private readonly host: PrismConsoleHost) {}

  async pageOfTab(tabId: number): Promise<PrismTabPage | null> {
    try {
      const tab = await chrome.tabs.get(tabId);
      const url = typeof tab.url === "string" ? tab.url : "";
      return { slotKey: extractIdentitySlotKey(url), url };
    } catch {
      return null;
    }
  }

  async submit(
    tabId: number,
    slotKey: IdentitySlotKey,
    tabUrl: string,
    payload: ConsoleSwitchPayload,
    landingTabId?: number,
  ): Promise<ConsoleSwitchDispatch> {
    const plan = planConsoleNavigation(tabUrl, payload.region);
    if (plan.kind === "home")
      this.host.note(CONSOLE_DESTINATION_HOME_NOTE[plan.reason], tabId, "info");
    const answer = await this.post(tabId, slotKey, plan.url, payload);
    if (!answer.ok) return { ok: false, code: answer.code };
    await this.host.measureSwitch(tabId, answer.destination);
    return {
      ok: true,
      submittedAt: answer.submittedAt,
      tokenSource: "prism",
      postedFromSlotKey: slotKey,
      landedTabId:
        landingTabId === undefined
          ? await this.open(answer.destination, tabId, tabUrl)
          : await this.land(answer.destination, landingTabId),
    };
  }

  async renew(
    slotKey: IdentitySlotKey,
    payload: ConsoleSwitchPayload,
  ): Promise<
    | { ok: true; renewedAt: number }
    | { ok: false; code: PendingTransitionFailureCode }
  > {
    const answer = await this.post(
      -1,
      slotKey,
      CONSOLE_RENEWAL_REDIRECT,
      payload,
    );
    return answer.ok
      ? { ok: true, renewedAt: answer.submittedAt }
      : { ok: false, code: answer.code };
  }

  private async post(
    tabId: number,
    slotKey: IdentitySlotKey,
    redirectUri: string,
    payload: ConsoleSwitchPayload,
  ): Promise<
    | { ok: true; destination: string; submittedAt: number }
    | { ok: false; code: PendingTransitionFailureCode }
  > {
    const differentiator = differentiatorOf(slotKey) ?? "";
    const url = prismSwitchUrl(differentiator);
    if (url === null) {
      this.host.note("CONSOLE_SWITCH_SLOT_UNUSABLE", tabId);
      return { ok: false, code: "CONSOLE_SWITCH_ENDPOINT_UNSUPPORTED" };
    }
    const submittedAt = Date.now();
    let status: number;
    let body: unknown;
    try {
      const response = await fetch(url, {
        method: "POST",
        credentials: "include",
        signal: networkDeadline(),
        headers: { ...PRISM_SWITCH_HEADERS },
        body: prismSwitchBody({
          accountRef: payload.accountRef,
          roleName: payload.roleName,
          displayName: payload.displayName,
          color: payload.color,
          redirectUri,
        }),
      });
      status = response.status;
      const read = await readCappedJson(response);
      if (read.ok) {
        body = read.value;
      } else {
        if (read.code === "RESPONSE_TOO_LARGE")
          this.host.note("CONSOLE_SWITCH_RESPONSE_TOO_LARGE", tabId);
        body = null;
      }
    } catch {
      this.host.note("CONSOLE_SWITCH_ENDPOINT_UNREACHABLE", tabId);
      return { ok: false, code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED" };
    }
    const answer = readPrismSwitchAnswer(status, body);
    if (!answer.ok) {
      this.host.note("CONSOLE_SWITCH_REFUSED", tabId);
      return { ok: false, code: answer.code };
    }
    return { ok: true, destination: answer.destination, submittedAt };
  }

  private async open(
    destination: string,
    anchorTabId: number,
    anchorUrl: string,
  ): Promise<number | null> {
    try {
      if (anchorUrl === BLANK_TAB_URL) {
        await chrome.tabs.update(anchorTabId, {
          url: destination,
          active: true,
        });
        return anchorTabId;
      }
      const tab = await chrome.tabs.create({ url: destination, active: true });
      return typeof tab.id === "number" ? tab.id : null;
    } catch {
      this.host.note("CONSOLE_SWITCH_DESTINATION_OPEN_FAILED", -1);
      return null;
    }
  }

  private async land(
    destination: string,
    tabId: number,
  ): Promise<number | null> {
    try {
      await chrome.tabs.update(tabId, { url: destination, active: true });
      return tabId;
    } catch {
      this.host.note("CONSOLE_SWITCH_DESTINATION_OPEN_FAILED", -1);
      return null;
    }
  }

  async leave(
    slotKey: IdentitySlotKey,
    now: () => number,
  ): Promise<ConsoleLeaveResult> {
    const url = buildSessionSignOutUrl(differentiatorOf(slotKey) ?? "");
    if (!url) {
      this.host.note("CONSOLE_SWITCH_SLOT_UNUSABLE", -1);
      return { ok: false, code: "CONSOLE_SWITCH_ENDPOINT_UNSUPPORTED" };
    }
    try {
      const response = await fetch(url, {
        credentials: "include",
        redirect: "manual",
        signal: networkDeadline(),
      });
      if (!response.ok && response.type !== "opaqueredirect") {
        this.host.note("CONSOLE_SWITCH_REFUSED", -1);
        return { ok: false, code: "CONSOLE_SWITCH_DESTINATION_REFUSED" };
      }
      return { ok: true, leftAt: now() };
    } catch {
      this.host.note("CONSOLE_SWITCH_ENDPOINT_UNREACHABLE", -1);
      return { ok: false, code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED" };
    }
  }
}
