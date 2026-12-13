import {
  extractIdentitySlotKey,
  type IdentitySlotKey,
} from "../domain/session";

export type ExpiredObservation =
  | {
      expired: true;
      observedAt: number;
      identitySlotKey: IdentitySlotKey;
      cause: "expired" | "signed-out";
    }
  | { expired: false }
  | null;

export interface LifecycleObservationBrowser {
  tabUrl(tabId: number): Promise<string | null>;
  observeExpired(tabId: number): Promise<ExpiredObservation>;
}

export interface LifecycleObservationTarget {
  observeExpired(
    tabId: number,
    url: string,
    observedAt: number,
    cause: "expired" | "signed-out",
  ): Promise<unknown>;
  observeRecoveredTab(
    tabId: number,
    observedAt: number,
    currentUrl: string,
  ): Promise<void>;
}

export const probeLifecycleTabs = async (
  tabIds: ReadonlyArray<number>,
  browser: LifecycleObservationBrowser,
  lifecycle: LifecycleObservationTarget,
  now = Date.now,
): Promise<void> => {
  for (const tabId of [...new Set(tabIds)]) {
    const url = await browser.tabUrl(tabId);
    const slotKey = url ? extractIdentitySlotKey(url) : null;
    if (!url || !slotKey) continue;

    const expired = await browser.observeExpired(tabId);
    if (expired?.expired && expired.identitySlotKey === slotKey) {
      await lifecycle.observeExpired(
        tabId,
        url,
        expired.observedAt,
        expired.cause,
      );
    } else if (expired && !expired.expired) {
      await lifecycle.observeRecoveredTab(tabId, now(), url);
    }
  }
};
