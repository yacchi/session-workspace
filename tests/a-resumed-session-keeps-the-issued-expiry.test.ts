import { describe, expect, it } from "vitest";
import { ChromeLifecycleBrowser } from "../src/background/message-router";
import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import {
  SessionLifecycleCoordinator,
  type LifecycleBrowser,
} from "../src/application/session-lifecycle-coordinator";
import { SessionReconciler } from "../src/application/session-reconciler";
import { SessionService } from "../src/application/session-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { TAB_RECOVERY_SCHEMA_VERSION } from "../src/domain/lifecycle";
import { parseIni } from "../src/domain/ini";
import {
  extractIdentitySlotKey,
  type AwsSessionRecord,
  type AwsSessionSnapshot,
  type IdentitySlotKey,
  type ObservedIdentity,
} from "../src/domain/session";
import {
  ChromeStorageLifecycleActionRepository,
  ChromeStorageLifecycleRepository,
  ChromeStorageRecoveryRepository,
} from "../src/infrastructure/lifecycle-repository";
import { ChromeStorageUiSettingsRepository } from "../src/infrastructure/ui-settings-repository";

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(value));
  }
}

type Reissue =
  | { ok: true; expiresAt?: number | null }
  | { ok: false; code: "ISSUE_DECLINED"; because?: string };

class ScriptedBrowser implements LifecycleBrowser {
  reissued = 0;
  issuable = true;
  offers: { key: IdentitySlotKey; profileName?: string; locale: string }[] = [];
  announced: { key: IdentitySlotKey; locale: string }[] = [];
  private queued: ((() => Reissue) | Reissue)[] = [];

  answer(value: (() => Reissue) | Reissue): void {
    this.queued.push(value);
  }
  async openSignOutDialog() {
    return null;
  }
  async openOfficialRoleLink() {
    return null;
  }
  async prepareManualReentry() {
    return false;
  }
  async submitExactRecovery() {
    return null;
  }
  async observeFreshSessionSnapshot() {
    return null;
  }
  async tabUrl(): Promise<string | null> {
    return null;
  }
  url = targetUrl;
  async captureTabUrls(tabIds: ReadonlyArray<number>) {
    return new Map<number, string>(tabIds.map((id) => [id, this.url]));
  }
  async observeExpired(): ReturnType<LifecycleBrowser["observeExpired"]> {
    return null;
  }
  async reloadTab() {
    return false;
  }
  async focusTab() {}
  async openConfirmedRecoveryPath() {
    return null;
  }
  async openMultiSessionEnablement() {
    return null;
  }
  async reissue(): Promise<Reissue> {
    this.reissued += 1;
    const next = this.queued.shift();
    if (!next) throw new Error("the issuer was asked but not answered");
    return typeof next === "function" ? next() : next;
  }
  async canReissue() {
    return this.issuable;
  }
  async offerResume(
    key: IdentitySlotKey,
    profileName: string,
    locale: string,
  ): Promise<void> {
    this.offers.push({ key, profileName, locale });
  }
  async announceResumed(key: IdentitySlotKey, locale: string): Promise<void> {
    this.announced.push({ key, locale });
  }
}

class ReloadingBrowser extends ScriptedBrowser {
  events: string[] = [];
  announce: "answers" | "never" | "rejects" = "answers";
  async tabUrl() {
    return this.url;
  }
  async observeExpired() {
    return {
      expired: true as const,
      observedAt: 150,
      identitySlotKey: targetKey,
      cause: "expired" as const,
    };
  }
  async reloadTab() {
    this.events.push("reload");
    return true;
  }
  async announceReloading(tabId: number) {
    this.events.push(`announce ${tabId}`);
    if (this.announce === "never") return new Promise<void>(() => undefined);
    if (this.announce === "rejects") throw new Error("the tab did not answer");
  }
}

const targetUrl = "https://target-slot.us-east-1.console.aws.amazon.com/";

const rawIni = `[credential]
aws_account_id = 111111111111
role_name = MainRole

[working]
source_profile = credential
role_arn = arn:aws:iam::222222222222:role/WorkingRole
`;

const configurationAt = (revision: number): ActiveConfiguration => {
  const graph = resolveConfiguration(parseIni(rawIni));
  return {
    schemaVersion: 1,
    rawIni,
    revision,
    graph,
    diagnostics: graph.diagnostics,
  };
};

const slot = (name: string): IdentitySlotKey =>
  extractIdentitySlotKey(`https://${name}.us-east-1.console.aws.amazon.com/`)!;
const sourceKey = slot("source-slot");
const targetKey = slot("target-slot");
const identityOf = (
  accountId: string,
  principal: string,
): ObservedIdentity => ({ accountId, accountName: null, principal });
const listRow = (key: IdentitySlotKey, identity: ObservedIdentity) => ({
  slotKey: key,
  identity,
  isCurrent: key === sourceKey,
  expiresAt: null,
});
const snapshot = (): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt: 100,
  current: listRow(
    sourceKey,
    identityOf("111111111111", "arn:aws:iam::111111111111:role/MainRole"),
  ),
  otherSessions: [
    listRow(
      targetKey,
      identityOf("222222222222", "arn:aws:iam::222222222222:role/WorkingRole"),
    ),
  ],
  awsReportedSessionCount: 2,
  canAddIdentity: true,
  multiSessionState: "enabled",
  enumerated: true,
  diagnostics: [],
});

const harness = (browser: ScriptedBrowser = new ScriptedBrowser()) => {
  let activeValue = configurationAt(4);
  const configuration = new ConfigurationService({
    read: async () => structuredClone(activeValue),
    write: async (value) => {
      activeValue = structuredClone(value);
    },
  });
  const sessions = new SessionService(new SessionReconciler());
  sessions.observe(
    snapshot(),
    [sourceKey, targetKey].map((key, index) => ({
      id: index + 1,
      url: `https://${key.split("|")[1]}.us-east-1.console.aws.amazon.com/`,
    })),
    Object.values(activeValue.graph.profilesByName),
    activeValue.revision,
  );
  const recordOf = (key: IdentitySlotKey): AwsSessionRecord =>
    sessions.records().find((record) => record.identitySlotKey === key)!;
  const source = recordOf(sourceKey);
  source.matchedProfileName = "credential";
  source.matchConfidence = "confirmed";
  const target = recordOf(targetKey);
  target.matchedProfileName = "working";
  target.matchConfidence = "confirmed";
  target.originalProvenance = "managed_role";
  target.credentialOrigin = "issue";
  target.credentialSourceSlotKey = null;
  target.credentialSourceProfileName = null;
  target.status = "expired";
  const local = new MemoryArea();
  const ephemeral = new MemoryArea();
  const actions = new ChromeStorageLifecycleActionRepository(
    local as unknown as chrome.storage.StorageArea,
  );
  const settings = new ChromeStorageUiSettingsRepository(
    local as unknown as chrome.storage.StorageArea,
  );
  const recovery = new ChromeStorageRecoveryRepository(
    ephemeral as unknown as chrome.storage.StorageArea,
  );
  const notes: string[] = [];
  const noted: { code: string; detail: Record<string, string | number> }[] = [];
  const clock = { now: 1_000 };
  let sequence = 0;
  const coordinator = new SessionLifecycleCoordinator(
    configuration,
    sessions,
    new ChromeStorageLifecycleRepository(
      local as unknown as chrome.storage.StorageArea,
    ),
    recovery,
    actions,
    settings,
    browser,
    () => clock.now,
    () => `token-${++sequence}`,
    () => "ja",
    (code, detail) => {
      notes.push(code);
      noted.push({ code, detail });
    },
  );
  return {
    coordinator,
    sessions,
    browser,
    actions,
    recovery,
    notes,
    noted,
    recordOf,
    clock,
  };
};

type Harness = ReturnType<typeof harness>;

const press = (h: Harness) =>
  h.coordinator.resumeFromConsolePress(2, targetKey);

const withRecovery = async (h: Harness) => {
  const lapsed = await h.coordinator.observeExpired(2, targetUrl, 150);
  expect(lapsed).not.toBeNull();
  h.browser.offers.length = 0;
  h.browser.announced.length = 0;
  h.notes.length = 0;
};

describe("the issuer's expiry reaches the lifecycle browser", () => {
  const browserWith = (
    issueAgain: () => Promise<{
      ok: boolean;
      code?: string;
      expiresAt?: number | null;
    }>,
    noteIssue: (code: string) => void = () => undefined,
  ) => new ChromeLifecycleBrowser(undefined, undefined, issueAgain, noteIssue);

  it("keeps the expiry the issuer answered with", async () => {
    const browser = browserWith(async () => ({
      ok: true,
      expiresAt: 1_700_003_600_000,
    }));

    expect(await browser.reissue("example-admin")).toEqual({
      ok: true,
      expiresAt: 1_700_003_600_000,
    });
  });

  it("answers no expiry as null", async () => {
    const browser = browserWith(async () => ({ ok: true }));

    expect(await browser.reissue("example-admin")).toEqual({
      ok: true,
      expiresAt: null,
    });
  });

  it("reports a refusal with the issuer's own code", async () => {
    const notes: string[] = [];
    const browser = browserWith(
      async () => ({
        ok: false,
        code: "IDENTITY_CENTER_AUTHORIZATION_REQUIRED",
      }),
      (code) => {
        notes.push(code);
      },
    );

    expect(await browser.reissue("example-admin")).toEqual({
      ok: false,
      code: "ISSUE_DECLINED",
      because: "IDENTITY_CENTER_AUTHORIZATION_REQUIRED",
    });
    expect(notes).toEqual(["IDENTITY_CENTER_AUTHORIZATION_REQUIRED"]);
  });
});

describe("the worker says the reload before it reloads the tab a press began", () => {
  const resumedBy = async (browser: ReloadingBrowser) => {
    const h = harness(browser);
    await withRecovery(h);
    browser.answer(() => {
      h.recordOf(targetKey).status = "active";
      return { ok: true, expiresAt: 3_601_000 };
    });
    expect(await press(h)).toEqual({ state: "resumed" });
    return h;
  };

  it("announces the reload, then reloads the pressed tab", async () => {
    const browser = new ReloadingBrowser();

    await resumedBy(browser);

    expect(browser.events).toEqual(["announce 2", "reload"]);
  });

  it("reloads when the tab never answers the announcement", async () => {
    const browser = new ReloadingBrowser();
    browser.announce = "never";

    await resumedBy(browser);

    expect(browser.events).toEqual(["announce 2", "reload"]);
  });

  it("reloads when the announcement is rejected", async () => {
    const browser = new ReloadingBrowser();
    browser.announce = "rejects";

    await resumedBy(browser);

    expect(browser.events).toEqual(["announce 2", "reload"]);
  });

  it("does not announce a reload that no press asked for", async () => {
    const browser = new ReloadingBrowser();
    const h = harness(browser);
    await h.recovery.mutate((state) => {
      state.tabs.push({
        schemaVersion: TAB_RECOVERY_SCHEMA_VERSION,
        tabId: 2,
        identitySlotKey: targetKey,
        capturedUrl: targetUrl,
        capturedAt: 100,
        expiresAt: 10_000,
        expiredAtActivationEpoch: 1,
        restorePending: true,
        lastReloadedActivationEpoch: null,
        lastReloadedAt: null,
        lastExpiredObservationAt: 100,
      });
    }, 1_000);

    h.recordOf(targetKey).activationEpoch = 2;

    expect(await h.coordinator.reloadSiblingOnActivation(2)).toBe(true);

    expect(browser.events).toEqual(["reload"]);
  });
});

describe("the press reloads the tab it was pressed on, as the page is now", () => {
  const movedUrl =
    "https://target-slot.us-east-1.console.aws.amazon.com/console/home";
  const otherSlotUrl = "https://source-slot.us-east-1.console.aws.amazon.com/";
  const resuming = (
    browser: ReloadingBrowser,
    h: Harness,
    moveDuringIssue: string | null,
  ) => {
    browser.answer(() => {
      h.recordOf(targetKey).status = "active";
      if (moveDuringIssue !== null) browser.url = moveDuringIssue;
      return { ok: true, expiresAt: 3_601_000 };
    });
  };

  it("reloads when the URL moved within the slot between the lapse and the press", async () => {
    const browser = new ReloadingBrowser();
    const h = harness(browser);
    await withRecovery(h);
    browser.url = movedUrl;
    resuming(browser, h, null);

    expect(await press(h)).toEqual({ state: "resumed" });

    expect(browser.events).toEqual(["announce 2", "reload"]);
  });

  it("declines the reload when the URL moves during the issue", async () => {
    const browser = new ReloadingBrowser();
    const h = harness(browser);
    await withRecovery(h);
    resuming(browser, h, movedUrl);

    expect(await press(h)).toEqual({ state: "resumed" });

    expect(browser.events).toEqual([]);
    expect(h.noted).toContainEqual({
      code: "CONSOLE_RELOAD_DECLINED",
      detail: { decision: "url-changed", tabId: 2 },
    });
  });

  it("does not take a press-time URL from another slot as the captured one", async () => {
    const browser = new ReloadingBrowser();
    const h = harness(browser);
    await withRecovery(h);
    browser.url = otherSlotUrl;
    resuming(browser, h, null);

    await press(h);

    expect(browser.events).toEqual([]);
    expect(h.noted).toContainEqual({
      code: "CONSOLE_RELOAD_DECLINED",
      detail: { decision: "url-changed", tabId: 2 },
    });
  });

  it("creates no record for a pressed tab that had none", async () => {
    const browser = new ReloadingBrowser();
    const h = harness(browser);
    await withRecovery(h);
    resuming(browser, h, null);

    await h.coordinator.resumeFromConsolePress(3, targetKey);

    const tabs = (await h.recovery.read(h.clock.now)).tabs.map(
      (tab) => tab.tabId,
    );
    expect(tabs).not.toContain(3);
  });
});

describe("a session resumed on the same slot keeps the issued expiry", () => {
  it("records the issued expiry when the resume lands", async () => {
    const h = harness();
    await withRecovery(h);
    h.browser.answer(() => {
      h.recordOf(targetKey).status = "active";
      return { ok: true, expiresAt: 3_601_000 };
    });

    expect(await press(h)).toEqual({ state: "resumed" });
    expect(h.recordOf(targetKey).expiresAt).toBe(3_601_000);
    expect(h.recordOf(targetKey).expirationSource).toBe("issued");
  });

  it("writes no expiry when the resume is not witnessed to land", async () => {
    const h = harness();
    await withRecovery(h);
    h.browser.answer({ ok: true, expiresAt: 3_601_000 });

    expect(await press(h)).toEqual({ state: "resumed" });
    expect(h.recordOf(targetKey).expiresAt).toBe(150);
    expect(h.recordOf(targetKey).expirationSource).not.toBe("issued");
  });
});
