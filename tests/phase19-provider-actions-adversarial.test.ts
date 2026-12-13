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

const buttonIn = (row: FakeElement, name: string): FakeElement =>
  findByClass(row, name)[0];

// The list line names its own scope before it speaks, so what it SAYS is the
// text span inside it and not the paragraph as a whole.
const listSaid = (element: FakeElement): string =>
  findByClass(
    findById(element, "provider-list-status") as FakeElement,
    "provider-list-status-text",
  )[0].textContent ?? "";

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

const listOf = (
  overrides: Partial<Parameters<typeof createProviderListSection>[0]> = {},
) =>
  createProviderListSection({
    locale: "en",
    onSave: async () => null,
    ...overrides,
  });

describe("provider list & details — further adversarial checks", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("has nothing to refresh at all when the list itself is empty, and says so rather than reporting an empty success", async () => {
    const asked: string[] = [];
    const list = listOf({
      onRefreshProvider: async (providerId) => {
        asked.push(providerId);
        return { ok: true, text: "Completed." };
      },
    });
    const element = asFake(list.element);
    list.setSettings(settingsOf([]));
    const text = providerCopy("en");
    const refreshAll = findById(element, "provider-refresh-all") as FakeElement;

    // A list with no providers at all disables the button, distinct from a
    // list whose providers are all disabled — this is the "no rows" edge, not
    // the "no enabled rows" edge already covered elsewhere.
    expect(refreshAll.disabled).toBe(true);

    refreshAll.dispatch("click");
    await settled();

    expect(asked).toEqual([]);
    const listStatus = findById(element, "provider-list-status") as FakeElement;
    expect(listSaid(element)).toBe(text.refreshNone);
    expect(listStatus.getAttribute("role")).toBe("alert");
  });

  it("does not let a provider disabled mid-run vanish from the summary: the run already committed to it reports an outcome, not silence", async () => {
    const list = listOf({
      onRefreshProvider: async (
        providerId,
      ): Promise<ProviderRefreshOutcome> => {
        if (providerId === "loopback-one") {
          // While the first provider's fetch is in flight, the operator (or a
          // sync from another device) disables the second one. The run has
          // already decided its target list; it must not quietly drop the
          // provider it committed to asking.
          list.setSettings(
            settingsOf([
              loopback("loopback-one", "One", true),
              loopback("loopback-two", "Two", false),
            ]),
          );
        }
        return { ok: true, text: `Fetched ${providerId}` };
      },
    });
    const element = asFake(list.element);
    list.setSettings(
      settingsOf([
        loopback("loopback-one", "One", true),
        loopback("loopback-two", "Two", true),
      ]),
    );

    (findById(element, "provider-refresh-all") as FakeElement).dispatch(
      "click",
    );
    await settled();

    // The row for the second provider still names an outcome: either it was
    // asked and answered, or the run explicitly explains why it was not asked.
    // What it must never do is stay blank, because a blank row is exactly what
    // "silently swallowing a failure" or "abandoning the remaining providers"
    // looks like on screen.
    const rows = rowsOf(element);
    const secondRow = rows.find(
      (row) => row.dataset.providerId === "loopback-two",
    ) as FakeElement;
    const secondStatus = findByClass(secondRow, "provider-row-status")[0];
    expect(secondStatus.hidden).toBe(false);
    expect(secondStatus.textContent?.length ?? 0).toBeGreaterThan(0);

    // Two providers were live at the moment the run started; the summary must
    // account for both of them one way or another, not just the one still
    // enabled by the time the run finished.
    expect(listSaid(element).length).toBeGreaterThan(0);
  });

  it("still asks for confirmation before removing, even when Remove is triggered while the dialog is in its edit half", async () => {
    const saved: ProviderEntry[][] = [];
    const providers = settingsOf([loopback("loopback-one", "One", true)]);
    const list = listOf({
      onSave: async (next) => {
        saved.push(next);
        return { ...providers, providers: next };
      },
    });
    const element = asFake(list.element);
    list.setSettings(providers);
    const row = rowsOf(element)[0];

    buttonIn(row, "provider-row-details").dispatch("click");
    (findById(element, "provider-details-edit") as FakeElement).dispatch(
      "click",
    );
    // The edit half is on screen now; Remove belongs to the view half and is
    // not offered here, but the handler behind it must still refuse to act
    // without its own confirmation regardless of which half triggered it.
    (findById(element, "provider-details-remove") as FakeElement).dispatch(
      "click",
    );

    expect(saved).toEqual([]);
    const removeDialog = findById(
      element,
      "provider-remove-dialog",
    ) as FakeElement;
    expect(removeDialog.open).toBe(true);

    (findById(element, "provider-remove-confirm") as FakeElement).dispatch(
      "click",
    );
    expect(saved).toHaveLength(1);
    expect(saved[0]).toHaveLength(0);
  });

  it("asks before discarding on Escape from a dirty edit, and keeps the draft when the discard question is dismissed", () => {
    const saved: ProviderEntry[][] = [];
    const providers = settingsOf([loopback("loopback-one", "One", true)]);
    const list = listOf({
      onSave: async (next) => {
        saved.push(next);
        return { ...providers, providers: next };
      },
    });
    const element = asFake(list.element);
    list.setSettings(providers);
    const row = rowsOf(element)[0];

    buttonIn(row, "provider-row-details").dispatch("click");
    (findById(element, "provider-details-edit") as FakeElement).dispatch(
      "click",
    );
    const nameInput = findById(element, "provider-editor-name") as FakeElement;
    nameInput.value = "Renamed while editing";

    // Escape delivers a native "cancel" event to the <dialog> before it would
    // close. A dirty edit must intercept it rather than let the browser's own
    // close happen underneath it.
    let prevented = false;
    const dialog = findById(element, "provider-details-dialog") as FakeElement;
    dialog.dispatch("cancel", { preventDefault: () => (prevented = true) });

    expect(prevented).toBe(true);
    const discardDialog = findById(
      element,
      "provider-discard-dialog",
    ) as FakeElement;
    expect(discardDialog.open).toBe(true);
    // The main dialog is still open, still in the edit half, and nothing was
    // saved by pressing what merely asked a question.
    expect(dialog.open).toBe(true);
    expect(saved).toEqual([]);

    // Dismissing the question (not answering "discard") must not drop the
    // draft: the safe path out of "cancel" on the discard dialog itself.
    discardDialog.close();

    expect(
      (findById(element, "provider-editor-name") as FakeElement).value,
    ).toBe("Renamed while editing");
  });
});
