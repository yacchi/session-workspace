import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  createProviderListSection,
  type ProviderRefreshOutcome,
} from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const asFake = (element: unknown): FakeElement => element as FakeElement;

const findById = (element: FakeElement, id: string): FakeElement | null => {
  if (element.id === id) return element;
  for (const child of element.children) {
    const found = findById(child, id);
    if (found) return found;
  }
  return null;
};

const findByClass = (element: FakeElement, name: string): FakeElement[] => {
  const found: FakeElement[] = [];
  for (const child of element.children) {
    if (child.className.split(/\s+/).includes(name)) found.push(child);
    found.push(...findByClass(child, name));
  }
  return found;
};

const rowsOf = (element: FakeElement): FakeElement[] =>
  findById(element, "provider-list-entries")?.children ?? [];

const statusOf = (row: FakeElement): FakeElement =>
  findByClass(row, "provider-row-status")[0];

// The list line names its own scope before it speaks, so what it SAYS is the
// text span inside it and not the paragraph as a whole.
const listSaid = (element: FakeElement): string =>
  findByClass(
    findById(element, "provider-list-status") as FakeElement,
    "provider-list-status-text",
  )[0].textContent ?? "";

// A macrotask boundary: every microtask the refresh queued has run by the time
// this resolves, which is what lets a test read the finished run.
const settled = async (): Promise<void> => {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
};

const loopback = (
  id: string,
  name: string,
  enabled: boolean,
): ProviderEntry => ({
  id,
  name,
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

// Two enabled providers and one disabled one: the run has something to do
// twice, something to skip, and therefore a summary worth reading.
const threeProviders = (): ProviderIntegrationSettings =>
  settingsOf([
    loopback("loopback-one", "One", true),
    loopback("loopback-two", "Two", true),
    loopback("loopback-off", "Off", false),
  ]);

const listOf = (
  overrides: Partial<Parameters<typeof createProviderListSection>[0]> = {},
) =>
  createProviderListSection({
    locale: "en",
    onSave: async () => null,
    ...overrides,
  });

describe("Fetching is one action on the whole configuration", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("drives every enabled provider from a single action and reports each outcome in its own row", async () => {
    const asked: string[] = [];
    let settledCount = 0;
    const list = listOf({
      onRefreshProvider: async (providerId) => {
        asked.push(providerId);
        return { ok: true, text: `Fetched ${providerId}` };
      },
      onRefreshSettled: () => {
        settledCount += 1;
      },
    });
    const element = asFake(list.element);
    list.setSettings(threeProviders());
    const text = providerCopy("en");
    const refreshAll = findById(element, "provider-refresh-all") as FakeElement;

    expect(refreshAll.tagName).toBe("button");
    expect(refreshAll.textContent).toBe(text.refreshAll);
    // No row offers a fetch of its own: there is exactly one place to press.
    for (const row of rowsOf(element))
      expect(findByClass(row, "provider-row-fetch")).toHaveLength(0);

    refreshAll.dispatch("click");
    await settled();

    // Every enabled provider was asked, in list order, and each row says what
    // happened to the provider it names.
    expect(asked).toEqual(["loopback-one", "loopback-two"]);
    const rows = rowsOf(element);
    expect(statusOf(rows[0]).textContent).toBe("Fetched loopback-one");
    expect(statusOf(rows[1]).textContent).toBe("Fetched loopback-two");
    for (const row of rows.slice(0, 2))
      expect(statusOf(row).classList.contains("failed")).toBe(false);

    // The run itself is reported once, for the list, because one script
    // over every enabled source is what it produced.
    const listStatus = findById(element, "provider-list-status") as FakeElement;
    expect(listStatus.hidden).toBe(false);
    expect(listSaid(element)).toBe(
      text.refreshSummary({ ok: 2, failed: 0, skipped: 1 }),
    );
    expect(listStatus.getAttribute("role")).toBe("status");
    // The auth read and the rebuilt views happen once, after the whole run:
    // they describe the configuration the run produced, which only exists when
    // every provider has been asked.
    expect(settledCount).toBe(1);
  });

  it("keeps refreshing the rest when one provider fails, and says which one failed", async () => {
    const asked: string[] = [];
    const list = listOf({
      onRefreshProvider: async (
        providerId,
      ): Promise<ProviderRefreshOutcome> => {
        asked.push(providerId);
        return providerId === "loopback-one"
          ? { ok: false, text: "The operation failed. (S3_FETCH_FAILED)" }
          : { ok: true, text: "Completed." };
      },
    });
    const element = asFake(list.element);
    list.setSettings(threeProviders());
    const text = providerCopy("en");

    (findById(element, "provider-refresh-all") as FakeElement).dispatch(
      "click",
    );
    await settled();

    // The failure did not end the run: the provider after it was still asked.
    expect(asked).toEqual(["loopback-one", "loopback-two"]);
    const rows = rowsOf(element);
    expect(statusOf(rows[0]).textContent).toBe(
      "The operation failed. (S3_FETCH_FAILED)",
    );
    expect(statusOf(rows[0]).classList.contains("failed")).toBe(true);
    expect(statusOf(rows[0]).getAttribute("role")).toBe("alert");
    // And what the others returned is still on screen, in their own rows.
    expect(statusOf(rows[1]).textContent).toBe("Completed.");
    expect(statusOf(rows[1]).classList.contains("failed")).toBe(false);

    const listStatus = findById(element, "provider-list-status") as FakeElement;
    expect(listSaid(element)).toBe(
      text.refreshSummary({ ok: 1, failed: 1, skipped: 1 }),
    );
    expect(listStatus.getAttribute("role")).toBe("alert");
  });

  it("survives a provider whose refresh throws instead of returning", async () => {
    const asked: string[] = [];
    const list = listOf({
      onRefreshProvider: async (providerId) => {
        asked.push(providerId);
        if (providerId === "loopback-one") throw new Error("transport gone");
        return { ok: true, text: "Completed." };
      },
    });
    const element = asFake(list.element);
    list.setSettings(threeProviders());

    (findById(element, "provider-refresh-all") as FakeElement).dispatch(
      "click",
    );
    await settled();

    expect(asked).toEqual(["loopback-one", "loopback-two"]);
    const rows = rowsOf(element);
    expect(statusOf(rows[0]).textContent).toContain("TEMPORARILY_UNAVAILABLE");
    expect(statusOf(rows[0]).classList.contains("failed")).toBe(true);
    expect(statusOf(rows[1]).textContent).toBe("Completed.");
  });

  it("skips a disabled provider and says so in its row rather than going quiet", async () => {
    const asked: string[] = [];
    const list = listOf({
      onRefreshProvider: async (providerId) => {
        asked.push(providerId);
        return { ok: true, text: "Completed." };
      },
    });
    const element = asFake(list.element);
    list.setSettings(threeProviders());
    const text = providerCopy("en");

    (findById(element, "provider-refresh-all") as FakeElement).dispatch(
      "click",
    );
    await settled();

    // A disabled provider is never fetched from...
    expect(asked).not.toContain("loopback-off");
    // ...and its row says why, so nobody has to wonder whether it was tried.
    const disabledRow = rowsOf(element)[2];
    expect(statusOf(disabledRow).hidden).toBe(false);
    expect(statusOf(disabledRow).textContent).toBe(text.refreshSkipped);
    expect(statusOf(disabledRow).classList.contains("failed")).toBe(false);
    expect(listSaid(element)).toBe(
      text.refreshSummary({ ok: 2, failed: 0, skipped: 1 }),
    );
  });

  it("refuses a run with nothing enabled instead of reporting an empty success", async () => {
    const asked: string[] = [];
    const list = listOf({
      onRefreshProvider: async (providerId) => {
        asked.push(providerId);
        return { ok: true, text: "Completed." };
      },
    });
    const element = asFake(list.element);
    list.setSettings(settingsOf([loopback("loopback-off", "Off", false)]));
    const text = providerCopy("en");

    (findById(element, "provider-refresh-all") as FakeElement).dispatch(
      "click",
    );
    await settled();

    expect(asked).toEqual([]);
    const listStatus = findById(element, "provider-list-status") as FakeElement;
    expect(listSaid(element)).toBe(text.refreshNone);
    expect(listStatus.getAttribute("role")).toBe("alert");
  });

  it("runs one refresh at a time and disables the list while it runs", async () => {
    let resolveFirst: (() => void) | null = null;
    const asked: string[] = [];
    const list = listOf({
      onRefreshProvider: async (providerId) => {
        asked.push(providerId);
        if (providerId === "loopback-one")
          await new Promise<void>((resolve) => {
            resolveFirst = resolve;
          });
        return { ok: true, text: "Completed." };
      },
    });
    const element = asFake(list.element);
    list.setSettings(threeProviders());
    const text = providerCopy("en");
    const refreshAll = findById(element, "provider-refresh-all") as FakeElement;

    refreshAll.dispatch("click");
    await settled();

    // The run is parked on the first provider: the row it is in says so, and
    // the action that started it cannot be pressed again on top of it.
    expect(statusOf(rowsOf(element)[0]).textContent).toBe(text.refreshRunning);
    expect(refreshAll.disabled).toBe(true);
    refreshAll.dispatch("click");
    await settled();
    expect(asked).toEqual(["loopback-one"]);

    (resolveFirst as unknown as () => void)();
    await settled();
    expect(asked).toEqual(["loopback-one", "loopback-two"]);
    expect(refreshAll.disabled).toBe(false);
  });
});
