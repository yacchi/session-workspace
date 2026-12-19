import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { createProviderRefreshRecorder } from "../src/application/provider-refresh-recorder";
import {
  describeProviderLastFetch,
  providerCopy,
} from "../src/application/provider-ui";
import {
  defaultProviderIntegrationSettings,
  migrateProviderIntegrationSettings,
  validateProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  recordProviderRefreshAttempt,
  sanitizeProviderRefreshStates,
  type ProviderRefreshStates,
} from "../src/domain/provider-refresh";
import { SYNCABLE_ITEM_BUDGET_BYTES } from "../src/domain/sync-storage";
import {
  DEFAULT_PROVIDER_CACHE_MAX_AGE_MINUTES,
  type ProviderCacheMaxAge,
} from "../src/domain/ui-settings";
import type { ProviderRefreshStateRepository } from "../src/infrastructure/provider-refresh-state-repository";
import type { ProviderRefreshSummary } from "../src/shared/provider-integration-messages";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const MINUTE = 60 * 1_000;

const entryOf = (id: string, enabled = true): ProviderEntry => ({
  id,
  name: id,
  kind: "loopback",
  enabled,
  endpoint: `http://127.0.0.1:8765/${id}`,
});

const settingsOf = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

const fakeStates = (
  initial: ProviderRefreshStates = {},
): ProviderRefreshStateRepository & { states: ProviderRefreshStates } => {
  const states: ProviderRefreshStates = { ...initial };
  return {
    states,
    read: async () => ({ ...states }),
    write: async (providerId, state) => {
      states[providerId] = state;
    },
    retain: async (providerIds) => {
      const keep = new Set(providerIds);
      for (const providerId of Object.keys(states))
        if (!keep.has(providerId)) delete states[providerId];
    },
  };
};

const recorderOf = (
  settings: ProviderIntegrationSettings,
  at = 1_000,
  {
    initial = {},
    connected = () => true,
    maxAge = DEFAULT_PROVIDER_CACHE_MAX_AGE_MINUTES,
  }: {
    initial?: ProviderRefreshStates;
    connected?: (providerId: string) => boolean;
    maxAge?: ProviderCacheMaxAge;
  } = {},
) => {
  const states = fakeStates(initial);
  const refreshed: string[] = [];
  const recorder: ReturnType<typeof createProviderRefreshRecorder> =
    createProviderRefreshRecorder({
      settings: async () => settings,
      refresh: async (providerId) => {
        refreshed.push(providerId);
        await new Promise((done) => setTimeout(done, 0));
        await recorder.recordFetch(providerId, true, null);
        return true;
      },
      connected: async (providerId) => connected(providerId),
      maxAge: async () => maxAge,
      states,
      now: () => at,
    });
  return { recorder, states, refreshed };
};

describe("what the service worker is wired to", () => {
  const worker = (): string =>
    readFileSync(
      resolve(__dirname, "../src/background/service-worker.ts"),
      "utf8",
    );

  // THE ROUTE THE POPUP DRAWS COMES FROM THE PROVIDER, not from the record.
  //
  // Optional on the port, so a build that forgets to wire it degrades quietly
  // to what the session remembers — which is the bug it exists to fix. Held to
  // being wired here, where forgetting is possible.
  it("hands the lifecycle browser the question only the issuer can answer", () => {
    expect(worker()).toContain("elevation.canReissue(profileName)");
  });

  // A TAB THAT DID NOT JOIN ITS GROUP SAYS WHY.
  //
  // Eight situations used to arrive as the same nothing, and a reader looking at
  // an ungrouped tab had nothing to read — asked directly on 2026-08-25, and the
  // answer was that it was in no log at all. Held to being wired, because the
  // reason exists only if somebody records it.
  it("records why a tab was not filed in its group", () => {
    const source = worker();
    const placement = source.slice(source.indexOf("const placeTab ="));
    expect(placement).toContain("TAB_NOT_GROUPED");
    // Only when something is wrong. A tab that joined is on the reader's screen
    // saying so, and a tab already filed where it belongs is the commonest
    // outcome of all — a line per tab load would drown the ring.
    expect(placement).toContain("!outcome.placed");
    expect(placement).toContain('outcome.reason !== "already-filed"');
    // The run's own ring, not the durable acts: this describes the browser
    // right now, not something the extension did to an AWS session.
    expect(placement).toContain('area: "session"');
  });

  // THE GROUP IS THE ACCOUNT'S, AND THE ACCOUNT IS ON THE TAB.
  //
  // Filing required a matched profile, which is a profile-sized guard on an
  // account-sized question — and it kept out the one tab that needed moving:
  // the basis session's, which has no profile to match. Nothing computed a
  // title for it, so the re-filing had nothing to compare. 実測 2026-08-25.
  it("names the group from the account in the URL, not from a matched profile", () => {
    const source = worker();
    const wanted = source.slice(source.indexOf("const wantedTabGroupTitle ="));
    const body = wanted.slice(0, wanted.indexOf("\n// WHAT TO CALL EACH"));

    expect(body).toContain("accountOfSlotHost(url)");
    // The record is consulted for AWS's alias and nothing else, so a session
    // the extension cannot attribute is still filed under its account.
    expect(body).not.toContain("matchedProfileName");
  });

  // THE NAME THE READER KEEPS THEIR ACCOUNTS BY, on AWS's own chooser page.
  //
  // It lists sessions by account number and role, and the profile is what they
  // actually know — 報告 2026-08-25. Held to being wired, because only the
  // background can answer it: the configuration is not readable from the page.
  it("answers the chooser with the profile first and the account after", () => {
    const source = worker();
    const naming = source.slice(source.indexOf("const nameSessionsForChooser"));
    const body = naming.slice(0, naming.indexOf("\nconst placeTab"));

    // Off means no names at all, so turning the switch off empties the page
    // rather than freezing what is on it.
    expect(body).toContain("sessionChooserNames");
    // The profile the reader named, and only failing that the account's own
    // name — which is the same name its tab group would carry.
    expect(body.indexOf("matchedProfileName")).toBeLessThan(
      body.indexOf("accountNameFor("),
    );
    expect(source).toContain("nameSessions: (slots)");
  });

  // MOVING A TAB IS THE ONE PLACEMENT THE READER WATCHES HAPPEN, so it is the
  // one success worth a line. A session that lands in another account used to
  // leave its tab in the old account's group — 実測 2026-08-25, one slot in two
  // groups at once.
  it("says when it took a tab out of a group it had made", () => {
    const source = worker();
    const placement = source.slice(source.indexOf("const placeTab ="));
    expect(placement).toContain("TAB_REGROUPED");
    expect(placement).toContain("outcome.placed && outcome.moved");
    // And the set of titles that are this feature's travels with the wanted
    // one: without it nothing may be moved out of anything.
    expect(placement).toContain("wanted.ours");
  });

  // WHAT THREW INSIDE A PAGE reaches the ring, or it reaches nowhere: a content
  // script's exceptions land in that page's console and the extension cannot
  // read them. Held to being wired, because the report exists only if somebody
  // records it. 2026-08-25.
  it("records what a content script reported as having thrown", () => {
    const source = worker();
    expect(source).toContain("onContentFailure:");
    const sink = source.slice(source.indexOf("onContentFailure:"));
    expect(sink).toContain("CONTENT_SCRIPT_FAILED");
    // The run's own ring: this is about the browser now, not about an AWS
    // session, so it does not belong in the durable acts.
    expect(sink).toContain('area: "session"');
  });

  // WHEN THIS CODE BECAME THE CODE. Recorded by the worker's own install hook,
  // because that is the only moment anything knows — and a release build's
  // revision is its version, which does not move while the code under it does.
  // THE TAB THE READER WAS LAST ON, kept where a dead worker cannot take it.
  //
  // MV3 destroys the worker between events, so a field on the module is empty
  // almost all of the time — 実測 2026-08-25, a report generated fifteen
  // seconds after the extension loaded, with the answer already gone. The
  // fourth time this shape was found in a day.
  it("keeps the last Console tab where a worker restart cannot lose it", () => {
    const source = worker();
    expect(source).toContain('"session.lastConsoleSlot"');
    expect(source).toContain("chrome.storage.session");
    // Not a module field, which is what it was.
    expect(source).not.toMatch(/let lastConsoleSlot/);
  });

  it("records when the extension was loaded", () => {
    const source = worker();
    expect(source).toContain("chrome.runtime.onInstalled.addListener");
    expect(source).toContain('"extension.loadedAt"');
  });

  it("routes the one refresh implementation through the same fetch the page uses", () => {
    const controller = readFileSync(
      resolve(__dirname, "../src/background/provider-runtime-controller.ts"),
      "utf8",
    );
    const refreshProvider = controller.slice(
      controller.indexOf("async refreshProvider("),
    );
    // Not a second fetch path: the trusted envelope is built here and handed to
    // the very method the message router calls, so the per-provider outcome
    // reporting and the diagnostics are the same ones.
    expect(refreshProvider).toContain("this.fetchOnce(action)");
    expect(refreshProvider).not.toContain("this.fetch(action)");
    const fetch = controller.slice(
      controller.indexOf("async fetch("),
      controller.indexOf("private fetchNeedsPortalSignIn("),
    );
    expect(fetch).toContain("this.fetchOnce(action)");
    expect(worker()).toContain(
      "refresh: (providerId) => providerRuntime.refreshProvider(providerId)",
    );
  });

  it("holds only the permissions it uses", () => {
    const manifest = JSON.parse(
      readFileSync(resolve(__dirname, "../public/manifest.json"), "utf8"),
    ) as { permissions: string[] };
    expect(manifest.permissions.sort()).toEqual([
      "alarms",
      // The permanent loopback redirect rule that captures the Identity Center
      // sign-in. It acts only on hosts the user has granted (127.0.0.1 is
      // requested at connect time), so it adds no reach by itself.
      "declarativeNetRequestWithHostAccess",
      "idle",
      "offscreen",
      // Injecting the content script into Console tabs that were already open
      // when this extension started — a declared script never reaches them,
      // and until it does nothing can observe the session they hold. It does
      // NOT widen reach: injection is confined to `host_permissions`.
      "scripting",
      "storage",
      "tabGroups",
      "tabs",
    ]);
  });
});

describe("the last fetch is recorded per provider and never syncs", () => {
  it("keeps the failure and the previous success apart", () => {
    const first = recordProviderRefreshAttempt(null, { at: 1_000, ok: true });
    expect(first.lastSuccessAt).toBe(1_000);
    expect(first.lastOutcome).toBe("ok");

    const failed = recordProviderRefreshAttempt(first, {
      at: 2_000,
      ok: false,
      failureCode: "TIMEOUT",
    });
    // The attempt moved; the success did not, so nothing on screen can present
    // an hours-old copy as if it had just arrived.
    expect(failed.lastAttemptAt).toBe(2_000);
    expect(failed.lastOutcome).toBe("failed");
    expect(failed.lastFailureCode).toBe("TIMEOUT");
    expect(failed.lastSuccessAt).toBe(1_000);
  });

  it("is not a syncable item", () => {
    expect(Object.keys(SYNCABLE_ITEM_BUDGET_BYTES)).not.toContain(
      "configuration.provider.refresh",
    );
    // And it is not smuggled into the synced definition either: the entry that
    // syncs says where to fetch from, and nothing about when this machine last
    // fetched or how it went.
    const settings = settingsOf([entryOf("loopback-one")]);
    expect(validateProviderIntegrationSettings(settings)).toBe(true);
    expect(JSON.stringify(settings)).not.toContain("lastAttemptAt");
    expect(
      validateProviderIntegrationSettings(
        settingsOf([
          {
            ...entryOf("loopback-one"),
            lastAttemptAt: 1_000,
          } as unknown as ProviderEntry,
        ]),
      ),
    ).toBe(false);
  });

  it("keeps the last fetch of each provider apart: one can fail while another succeeds", async () => {
    const { recorder, states } = recorderOf(
      settingsOf([entryOf("loopback-one"), entryOf("two")]),
    );

    await recorder.recordFetch("loopback-one", true, null);
    await recorder.recordFetch("two", false, "TIMEOUT");

    expect(states.states["loopback-one"].lastOutcome).toBe("ok");
    expect(states.states["two"].lastOutcome).toBe("failed");
    expect(states.states["two"].lastFailureCode).toBe("TIMEOUT");
    expect(JSON.stringify(states.states)).not.toContain("endpoint");
  });

  it("keeps a record written with the retired back-off field", () => {
    expect(
      sanitizeProviderRefreshStates({
        "loopback-one": {
          schemaVersion: 1,
          lastAttemptAt: 2_000,
          lastOutcome: "failed",
          lastSuccessAt: 1_000,
          lastFailureCode: "AUTHORIZATION_EXPIRED",
          backoffUntil: 9_000,
        },
      }),
    ).toEqual({
      "loopback-one": {
        schemaVersion: 1,
        lastAttemptAt: 2_000,
        lastOutcome: "failed",
        lastSuccessAt: 1_000,
        lastFailureCode: "AUTHORIZATION_EXPIRED",
      },
    });
  });
});

describe("a sign-in fetches once", () => {
  it("fetches the provider that was signed in to", async () => {
    const { recorder, refreshed } = recorderOf(
      settingsOf([entryOf("loopback-one"), entryOf("two")]),
    );

    await recorder.authorized("two");

    expect(refreshed).toEqual(["two"]);
  });

  it("fetches nothing for a disabled or unknown provider", async () => {
    const { recorder, refreshed } = recorderOf(
      settingsOf([entryOf("loopback-one", false)]),
    );

    await recorder.authorized("loopback-one");
    await recorder.authorized("gone");

    expect(refreshed).toEqual([]);
  });
});

describe("opening the popup or the options page fetches a stale provider", () => {
  const NOW = 1_000 * MINUTE;
  const fetchedAt = (at: number) =>
    recordProviderRefreshAttempt(null, { at, ok: true });

  it("fetches a connected provider last fetched over an hour ago, and one never fetched", async () => {
    const { recorder, refreshed } = recorderOf(
      settingsOf([entryOf("old"), entryOf("never")]),
      NOW,
      { initial: { old: fetchedAt(NOW - 61 * MINUTE) } },
    );

    await recorder.refreshStale();

    expect(refreshed).toEqual(["old", "never"]);
  });

  it("leaves a provider fetched within the hour alone", async () => {
    const { recorder, refreshed } = recorderOf(
      settingsOf([entryOf("fresh")]),
      NOW,
      { initial: { fresh: fetchedAt(NOW - 59 * MINUTE) } },
    );

    await recorder.refreshStale();

    expect(refreshed).toEqual([]);
  });

  it("does not fetch a provider that is not connected or is turned off", async () => {
    const { recorder, refreshed } = recorderOf(
      settingsOf([entryOf("signed-out"), entryOf("off", false)]),
      NOW,
      { connected: (providerId) => providerId !== "signed-out" },
    );

    await recorder.refreshStale();

    expect(refreshed).toEqual([]);
  });

  it("fetches once when pages open in quick succession", async () => {
    const { recorder, refreshed } = recorderOf(
      settingsOf([entryOf("old")]),
      NOW,
    );

    await Promise.all([recorder.refreshStale(), recorder.refreshStale()]);
    await recorder.refreshStale();

    expect(refreshed).toEqual(["old"]);
  });

  it("does not fetch again during a sign-in fetch of the same provider", async () => {
    const { recorder, refreshed } = recorderOf(
      settingsOf([entryOf("new")]),
      NOW,
    );

    await Promise.all([recorder.authorized("new"), recorder.refreshStale()]);

    expect(refreshed).toEqual(["new"]);
  });

  it("uses the configured age instead of an hour", async () => {
    const { recorder, refreshed } = recorderOf(
      settingsOf([entryOf("recent"), entryOf("older")]),
      NOW,
      {
        initial: {
          recent: fetchedAt(NOW - 25 * MINUTE),
          older: fetchedAt(NOW - 31 * MINUTE),
        },
        maxAge: 30,
      },
    );

    await recorder.refreshStale();

    expect(refreshed).toEqual(["older"]);
  });

  it("fetches nothing on open when set to manual, not even a provider never fetched", async () => {
    const { recorder, refreshed } = recorderOf(
      settingsOf([entryOf("old"), entryOf("never")]),
      NOW,
      {
        initial: { old: fetchedAt(NOW - 3 * 24 * 60 * MINUTE) },
        maxAge: "manual",
      },
    );

    await recorder.refreshStale();

    expect(refreshed).toEqual([]);
  });

  it("still fetches after a sign-in when set to manual", async () => {
    const { recorder, refreshed } = recorderOf(
      settingsOf([entryOf("signed-in")]),
      NOW,
      { maxAge: "manual" },
    );

    await recorder.authorized("signed-in");

    expect(refreshed).toEqual(["signed-in"]);
  });

  it("does not retry on every open after a failed fetch", async () => {
    const { recorder, refreshed } = recorderOf(
      settingsOf([entryOf("failing")]),
      NOW,
      {
        initial: {
          failing: recordProviderRefreshAttempt(
            fetchedAt(NOW - 3 * 60 * MINUTE),
            {
              at: NOW - 5 * MINUTE,
              ok: false,
              failureCode: "PROVIDER_UNAVAILABLE",
            },
          ),
        },
      },
    );

    await recorder.refreshStale();

    expect(refreshed).toEqual([]);
  });
});

describe("a refused role fetches the provider that supplied it", () => {
  const NOW = 1_000 * MINUTE;
  const fresh = {
    owner: recordProviderRefreshAttempt(null, { at: NOW - MINUTE, ok: true }),
  };

  it("fetches the owning provider once, however recently it was fetched", async () => {
    const { recorder, refreshed } = recorderOf(
      settingsOf([entryOf("owner"), entryOf("other")]),
      NOW,
      { initial: fresh },
    );

    await Promise.all([
      recorder.roleRefused("owner"),
      recorder.roleRefused("owner"),
    ]);

    expect(refreshed).toEqual(["owner"]);
  });

  it("fetches nothing when set to manual", async () => {
    const { recorder, refreshed } = recorderOf(
      settingsOf([entryOf("owner")]),
      NOW,
      { initial: fresh, maxAge: "manual" },
    );

    await recorder.roleRefused("owner");

    expect(refreshed).toEqual([]);
  });

  it("fetches nothing for a provider that is not connected or is turned off", async () => {
    const { recorder, refreshed } = recorderOf(
      settingsOf([entryOf("signed-out"), entryOf("off", false)]),
      NOW,
      { connected: (providerId) => providerId !== "signed-out" },
    );

    await recorder.roleRefused("signed-out");
    await recorder.roleRefused("off");

    expect(refreshed).toEqual([]);
  });
});

describe("the provider definition no longer carries an interval", () => {
  it("refuses a list that still has one, so the field cannot come back", () => {
    expect(
      validateProviderIntegrationSettings(
        settingsOf([
          {
            ...entryOf("loopback-one"),
            refreshIntervalMinutes: 15,
          } as unknown as ProviderEntry,
        ]),
      ),
    ).toBe(false);
  });

  it("still validates a list written before automatic refresh existed", () => {
    expect(
      validateProviderIntegrationSettings(
        settingsOf([entryOf("loopback-one")]),
      ),
    ).toBe(true);
  });

  it("loads a stored list that carries per-provider intervals, keeping every provider", () => {
    const stored = {
      ...settingsOf([
        { ...entryOf("loopback-one"), refreshIntervalMinutes: 360 },
        { ...entryOf("loopback-two"), refreshIntervalMinutes: 60 },
        entryOf("loopback-three"),
      ] as unknown as ProviderEntry[]),
    };

    const migrated = migrateProviderIntegrationSettings(stored);

    // Nothing is dropped over a field this build does not know: the entries
    // survive, the field does not.
    expect(migrated.providers.map((entry) => entry.id)).toEqual([
      "loopback-one",
      "loopback-two",
      "loopback-three",
    ]);
    expect(JSON.stringify(migrated)).not.toContain("refreshIntervalMinutes");
    expect(validateProviderIntegrationSettings(migrated)).toBe(true);
  });
});

describe("the last fetch is rendered per provider", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  const asFake = (element: unknown): FakeElement => element as FakeElement;
  const findByClass = (element: FakeElement, name: string): FakeElement[] => {
    const found: FakeElement[] = [];
    for (const child of element.children) {
      if (child.className.split(/\s+/).includes(name)) found.push(child);
      found.push(...findByClass(child, name));
    }
    return found;
  };
  const summaryOf = (
    providerId: string,
    overrides: Partial<ProviderRefreshSummary> = {},
  ): ProviderRefreshSummary => ({
    schemaVersion: 1,
    providerId,
    lastAttemptAt: null,
    lastOutcome: null,
    lastSuccessAt: null,
    lastFailureCode: null,
    ...overrides,
  });

  // Every value on a card is a term and its value, so a line the eye reads as
  // "Last Fetch: ..." is two elements in the DOM. This puts them back together
  // in the order they are rendered.
  const factLines = (element: FakeElement): string[] => {
    const values = findByClass(element, "provider-fact-value");
    return findByClass(element, "provider-fact-term").map(
      (term, index) =>
        `${term.textContent ?? ""}: ${values[index]?.textContent ?? ""}`,
    );
  };

  it("says when each provider was last fetched, and whether it worked", () => {
    const list = createProviderListSection({
      locale: "en",
      onSave: async () => null,
    });
    const element = asFake(list.element);
    list.setSettings(
      settingsOf([entryOf("loopback-one"), entryOf("loopback-two")]),
    );
    const text = providerCopy("en");
    const at = Date.UTC(2026, 0, 2, 3, 4, 5);
    list.setRefreshes([
      summaryOf("loopback-one", {
        lastAttemptAt: at,
        lastOutcome: "ok",
        lastSuccessAt: at,
      }),
      summaryOf("loopback-two", {
        lastAttemptAt: at,
        lastOutcome: "failed",
        lastFailureCode: "TIMEOUT",
        lastSuccessAt: at - 60 * MINUTE,
      }),
    ]);

    const details = factLines(element);
    const when = new Date(at).toLocaleString("en");
    expect(details).toContain(`${text.lastFetch}: ${text.lastFetchOk(when)}`);
    // The failure names itself AND says how old the copy on screen really is:
    // a stale success is never presented as current, and never hidden either.
    const failed = details.find((line) => line.includes("TIMEOUT")) ?? "";
    expect(failed).toContain(text.lastFetchFailed(when, "TIMEOUT"));
    expect(failed).toContain(
      text.lastFetchLastSuccess(
        new Date(at - 60 * MINUTE).toLocaleString("en"),
      ),
    );
  });

  it("says so plainly when a provider has never been fetched from", () => {
    const list = createProviderListSection({
      locale: "en",
      onSave: async () => null,
    });
    const element = asFake(list.element);
    list.setSettings(settingsOf([entryOf("loopback-one")]));
    list.setRefreshes([]);
    const text = providerCopy("en");

    expect(factLines(element)).toContain(
      `${text.lastFetch}: ${text.lastFetchNever}`,
    );
  });

  it("says the last-fetch record stays in this browser, and offers no interval", () => {
    const list = createProviderListSection({
      locale: "en",
      onSave: async () => null,
    });
    const element = asFake(list.element);
    const findById = (node: FakeElement, id: string): FakeElement | null => {
      if (node.id === id) return node;
      for (const child of node.children) {
        const found = findById(child, id);
        if (found) return found;
      }
      return null;
    };

    expect(findById(element, "options-auto-refresh")).toBeNull();
    expect(
      findById(element, "provider-refresh-all-help")?.textContent,
    ).toContain(providerCopy("en").lastFetchLocal);
  });

  it("describes a never-fetched provider without inventing a time", () => {
    const text = providerCopy("ja");
    expect(describeProviderLastFetch(text, null, "ja")).toEqual({
      text: text.lastFetchNever,
      alert: false,
    });
  });
});
