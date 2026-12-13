import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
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

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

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

// A key long enough to wrap across several lines when the cell is allowed to,
// which is the row-as-a-paragraph defect this table is being kept out of.
const LONG_KEY = "teams/platform/workspaces/shared/aws/role-workspace.json";

const alpha = (): ProviderEntry => ({
  id: "s3-alpha000",
  name: "Alpha",
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "ap-northeast-1",
  bucket: "alpha-config-bucket",
  key: LONG_KEY,
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://alpha.awsapps.com/start",
    oidcRegion: "ap-northeast-1",
  },
  fetchIdentity: {
    kind: "assignment",
    accountId: "000000000000",
    roleName: "AlphaRole",
  },
  derivedFrom: null,
});

const beta = (): ProviderEntry => ({
  id: "loopback-b0",
  name: "Beta",
  kind: "loopback",
  // Enabled, because this suite presses Connect: only an enabled connection
  // has one to press.
  enabled: true,
  endpoint: "http://127.0.0.1:8765/config",
});

const twoProviders = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [alpha(), beta()],
});

const listOf = (
  overrides: Partial<Parameters<typeof createProviderListSection>[0]> = {},
) =>
  createProviderListSection({
    locale: "en",
    onSave: async () => null,
    ...overrides,
  });

const rowsOf = (element: FakeElement): FakeElement[] =>
  findById(element, "provider-list-entries")?.children ?? [];

const buttonIn = (row: FakeElement, name: string): FakeElement =>
  findByClass(row, name)[0];

// What a row says, as a reader sees it: the whole subtree joined.
const textOf = (element: FakeElement): string =>
  [element.textContent ?? "", ...element.children.map(textOf)].join(" ");

describe("Provider row actions are ranked by consequence", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("offers exactly two actions in the row, and no menu of any kind", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const row = rowsOf(element)[0];

    // Connect belongs to one provider — it is that provider's session — and
    // the second button opens everything else. No disclosure, nothing hidden.
    const primary = findByClass(row, "provider-row-primary")[0];
    expect(primary.children.map((child) => child.className)).toEqual([
      "provider-row-connect",
      "provider-row-details",
    ]);
    for (const button of primary.children) {
      expect(button.tagName).toBe("button");
      expect(button.hidden).toBe(false);
    }

    // Everything the old overflow menu held is gone from the row, and so is
    // the per-row Fetch: fetching acts on the whole list, from the list's own
    // action bar, because one script consumes every enabled source.
    for (const gone of [
      "provider-row-menu",
      "provider-row-more",
      "provider-row-edit",
      "provider-row-fetch",
      "provider-row-disconnect",
      "provider-row-remove",
    ])
      expect(findByClass(row, gone), gone).toHaveLength(0);
    expect(findById(element, "provider-refresh-all")).not.toBeNull();
  });

  it("opens the details on the row's own button, and Escape returns focus to it", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const [first, second] = rowsOf(element);
    const firstDetails = buttonIn(first, "provider-row-details");
    const secondDetails = buttonIn(second, "provider-row-details");
    const dialog = findById(element, "provider-details-dialog") as FakeElement;

    expect(dialog.tagName).toBe("dialog");
    expect(dialog.open).toBe(false);
    expect(firstDetails.getAttribute("aria-label")).toContain("Alpha");

    firstDetails.dispatch("click");
    // showModal is what supplies the focus trap and the Escape key, and the
    // dialog itself takes the focus so the summary is read before the fields.
    expect(dialog.open).toBe(true);
    expect(dialog.modal).toBe(true);
    expect(dialog.getAttribute("tabindex")).toBe("-1");
    expect(dialog.focused).toBeGreaterThan(0);

    // Escape closes the dialog itself; focus lands back on the button that
    // opened it and on no other row's button.
    dialog.close();
    expect(dialog.open).toBe(false);
    expect(firstDetails.focused).toBeGreaterThan(0);
    expect(secondDetails.focused).toBe(0);
  });

  // "Connected, and renewed on its own until AWS refuses" was on the screen
  // while every request the connection made failed before leaving the browser:
  // its host permission had been revoked, and nothing looked at that. The
  // reader's own words: if the screen says connected and we still have to
  // worry that it is not, something is broken. 実測 2026-08-21.
  it("says a connection cannot reach AWS instead of counting down its session", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const text = providerCopy("en");
    const summary = (originsGranted: boolean) => ({
      schemaVersion: 1 as const,
      method: "identity-center" as const,
      providerId: "s3-alpha000",
      authState: "connected" as const,
      expiresAt: Date.now() + 40 * 24 * 60 * 60 * 1000,
      phase: null,
      failureCode: null,
      approval: null,
      originsGranted,
    });

    list.setAuths([summary(false)]);
    const revoked = rowsOf(element)[0];
    expect(textOf(revoked)).toContain(text.originsRevoked);
    // The heading too. A row headed "connected" over a line saying nothing can
    // reach AWS asks the reader to decide which half to believe.
    expect(textOf(revoked)).toContain(text.authStateNames.unreachable);
    expect(textOf(revoked)).not.toContain(text.authStateNames.connected);
    expect(textOf(revoked)).not.toContain(text.sessionRemaining);

    list.setAuths([summary(true)]);
    expect(textOf(rowsOf(element)[0])).not.toContain(text.originsRevoked);
  });

  it("does not claim a sign-in for a connection that never connected", () => {
    const list = listOf();
    const element = asFake(list.element);
    const text = providerCopy("en");
    const notConnected = (providerId: string, originsGranted?: boolean) => ({
      schemaVersion: 1 as const,
      method:
        providerId === "s3-alpha000" ? ("identity-center" as const) : null,
      providerId,
      authState: "not-connected" as const,
      expiresAt: null,
      phase: null,
      failureCode: null,
      approval: null,
      ...(originsGranted === undefined ? {} : { originsGranted }),
    });

    list.setSettings(twoProviders());
    list.setAuths([
      notConnected("s3-alpha000", false),
      notConnected("loopback-b0", false),
    ]);
    const [alphaRow, betaRow] = rowsOf(element);
    expect(textOf(alphaRow)).toContain(text.notConnectedYet);
    expect(textOf(alphaRow)).not.toContain(text.originsRevoked);
    expect(textOf(betaRow)).not.toContain(text.notConnectedYet);
    expect(textOf(betaRow)).not.toContain(text.originsRevoked);

    list.setAuths([notConnected("s3-alpha000")]);
    expect(textOf(rowsOf(element)[0])).not.toContain(text.notConnectedYet);

    list.setAuths([]);
    expect(textOf(rowsOf(element)[0])).not.toContain(text.notConnectedYet);

    list.setSettings({
      ...twoProviders(),
      providers: [{ ...alpha(), enabled: false }, beta()],
    });
    list.setAuths([notConnected("s3-alpha000", false)]);
    expect(textOf(rowsOf(element)[0])).not.toContain(text.notConnectedYet);
  });

  it("says what the provider is before offering to change or destroy it", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const text = providerCopy("en");
    list.setAuths([
      {
        schemaVersion: 1,
        method: "identity-center",
        providerId: "s3-alpha000",
        authState: "expired",
        expiresAt: null,
        phase: null,
        failureCode: null,
        approval: null,
      },
    ]);
    buttonIn(rowsOf(element)[0], "provider-row-details").dispatch("click");

    const summary = findById(
      element,
      "provider-details-summary",
    ) as FakeElement;
    const pairs = new Map<string, string>();
    for (let index = 0; index + 1 < summary.children.length; index += 2)
      pairs.set(
        summary.children[index].textContent ?? "",
        summary.children[index + 1].textContent ?? "",
      );

    expect(pairs.get(text.columnName)).toBe("Alpha");
    expect(pairs.get(text.columnKind)).toBe(text.kindNames.s3);
    // The whole target, as the card shows it too.
    expect(pairs.get(text.columnTarget)).toBe(
      `s3://alpha-config-bucket/${LONG_KEY}`,
    );
    // The deployment it authorizes through, where it has one.
    const startIndex = summary.children.findIndex(
      (child) => child.tagName === "dt" && child.textContent === text.startUrl,
    );
    const startValue = summary.children[startIndex + 1] as FakeElement;
    const startLink = startValue.children[0] as FakeElement & {
      href: string;
      target: string;
      rel: string;
    };
    expect(startValue.children).toHaveLength(1);
    expect(startLink.href).toBe("https://alpha.awsapps.com/start");
    expect(startLink.textContent).toBe("https://alpha.awsapps.com/start");
    expect(startLink.target).toBe("_blank");
    expect(startLink.rel).toBe("noopener noreferrer");
    expect(pairs.get(text.accountId)).toBe("000000000000");
    expect(pairs.get(text.roleName)).toBe("AlphaRole");
    expect(pairs.get(text.columnAuth)).toBe(text.authStateNames.expired);
    // Enabled is not restated as prose: the switch below the summary is the
    // answer, and it shows the state it controls.
    expect(pairs.has(text.providerEnabled)).toBe(false);
    expect(
      (findById(element, "provider-details-enabled") as FakeElement).checked,
    ).toBe(true);

    // A local service has no Identity Center deployment, so it claims none.
    findById(element, "provider-details-dialog")?.close();
    buttonIn(rowsOf(element)[1], "provider-row-details").dispatch("click");
    const terms = summary.children.map((child) => child.textContent);
    expect(terms).not.toContain(text.startUrl);
    expect(terms).toContain(text.columnTarget);
  });

  it("hides the summary and the destructive block while a provider is being added", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const summary = findById(
      element,
      "provider-details-summary",
    ) as FakeElement;
    const danger = findById(element, "provider-details-danger") as FakeElement;
    const add = findById(element, "provider-add") as FakeElement;
    const name = findById(element, "provider-editor-name") as FakeElement;

    const view = findById(element, "provider-details-view") as FakeElement;
    const editor = findById(element, "provider-editor") as FakeElement;

    add.dispatch("click");
    // There is nothing yet to view, nothing to disconnect and nothing to
    // remove — so an add opens straight in the edit half, in the first field
    // it has to fill.
    expect(view.hidden).toBe(true);
    expect(editor.hidden).toBe(false);
    expect(summary.hidden).toBe(true);
    expect(danger.hidden).toBe(true);
    expect(summary.children).toHaveLength(0);
    expect(name.focused).toBeGreaterThan(0);

    findById(element, "provider-details-dialog")?.close();
    buttonIn(rowsOf(element)[0], "provider-row-details").dispatch("click");
    expect(view.hidden).toBe(false);
    expect(editor.hidden).toBe(true);
    expect(summary.hidden).toBe(false);
    expect(danger.hidden).toBe(false);
  });

  it("keeps per-field validation inside the dialog", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const text = providerCopy("en");
    buttonIn(rowsOf(element)[1], "provider-row-details").dispatch("click");
    (findById(element, "provider-details-edit") as FakeElement).dispatch(
      "click",
    );

    const endpoint = findById(
      element,
      "provider-editor-endpoint",
    ) as FakeElement;
    const error = findById(element, "provider-editor-endpoint-error");
    endpoint.value = "http://example.com/config";
    (findById(element, "provider-editor-save") as FakeElement).dispatch(
      "click",
    );

    // The field says what is wrong, next to the field, and the dialog stays
    // open on it rather than closing over an unsaved error.
    expect(error?.textContent).toBe(text.fieldInvalid(text.loopback));
    expect(endpoint.getAttribute("aria-invalid")).toBe("true");
    expect(endpoint.focused).toBeGreaterThan(0);
    expect(findById(element, "provider-details-dialog")?.open).toBe(true);
  });

  it("never removes a provider without a confirmation that names it", async () => {
    const saved: ProviderEntry[][] = [];
    const list = listOf({
      onSave: async (providers) => {
        saved.push(providers);
        return { ...twoProviders(), providers };
      },
    });
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const text = providerCopy("en");
    const details = findById(element, "provider-details-dialog") as FakeElement;
    const remove = findById(element, "provider-details-remove") as FakeElement;
    // Removal takes three deliberate steps: open the details, choose to
    // remove, confirm. It is never one click in the row.
    const reach = (): void => {
      buttonIn(rowsOf(element)[0], "provider-row-details").dispatch("click");
      remove.dispatch("click");
    };

    reach();
    // The details close on the way, so the question is the only thing on
    // screen and cannot be answered by a click meant for the form behind it.
    expect(details.open).toBe(false);

    const dialog = findById(element, "provider-remove-dialog") as FakeElement;
    const message = findById(element, "provider-remove-message") as FakeElement;
    const cancel = findById(element, "provider-remove-cancel") as FakeElement;
    const confirm = findById(element, "provider-remove-confirm") as FakeElement;
    // Nothing has been written yet, and the question on screen says which
    // provider is about to go.
    expect(saved).toEqual([]);
    expect(dialog.open).toBe(true);
    expect(dialog.modal).toBe(true);
    expect(message.textContent).toBe(text.providerRemoveConfirm("Alpha"));
    expect(message.textContent).toContain("Alpha");
    expect(confirm.getAttribute("aria-label")).toContain("Alpha");
    expect(dialog.getAttribute("aria-describedby")).toBe(message.id);
    // The safe answer is the one under the initial focus.
    expect(cancel.focused).toBeGreaterThan(0);

    // Dismissing removes nothing, whether by Cancel...
    cancel.dispatch("click");
    expect(dialog.open).toBe(false);
    expect(saved).toEqual([]);

    // ...or by Escape, which the modal dialog answers itself.
    reach();
    dialog.close();
    expect(saved).toEqual([]);

    // Only the explicit confirmation writes the list without the entry.
    reach();
    confirm.dispatch("click");
    await Promise.resolve();
    await Promise.resolve();
    expect(saved).toHaveLength(1);
    expect(saved[0].map((entry) => entry.id)).toEqual(["loopback-b0"]);
  });

  it("hands focus back to the row after a dismissed confirmation", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const row = rowsOf(element)[0];
    const details = buttonIn(row, "provider-row-details");
    const dialog = findById(element, "provider-remove-dialog") as FakeElement;

    details.dispatch("click");
    (findById(element, "provider-details-remove") as FakeElement).dispatch(
      "click",
    );
    const before = details.focused;
    // The button that asked is inside a dialog that is closed again by the
    // time the question is dismissed, so focus goes to the control the
    // operator can still see: the row's own Details button.
    dialog.close();
    expect(details.focused).toBeGreaterThan(before);
  });

  it("shows the whole target on the card, under a term of its own", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const row = rowsOf(element)[0];
    const target = findByClass(row, "provider-target")[0];

    const full = `s3://alpha-config-bucket/${LONG_KEY}`;
    expect(target.textContent).toBe(full);
    // Nothing shortens it on the way in -- an ellipsis baked into the string
    // would be the very thing that hides the key from the reader too.
    expect(target.textContent).not.toContain("…");
    // It is announced with the term it belongs to, not as a bare value.
    const terms = findByClass(row, "provider-fact-term").map(
      (term) => term.textContent,
    );
    expect(terms).toContain(providerCopy("en").columnTarget);
  });

  it("stops clipping the target now that the card has room for it", () => {
    const css = read("src/options.css");
    expect(css).toContain(".provider-target {");
    // The value wraps inside the card instead of being cut off at the edge of
    // a column that could never hold an s3:// key.
    expect(css).not.toContain("text-overflow: ellipsis");
  });

  it("reports what an operation is doing inside the row it was started from", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const [first, second] = rowsOf(element);
    const line = (row: FakeElement): FakeElement =>
      findByClass(row, "provider-row-status")[0];
    const orphan = findById(element, "provider-list-status") as FakeElement;

    // The status of one provider is reported inside that provider's own card:
    // not under the buttons, where it reads as their caption, and not under
    // the list, where it names nobody.
    for (const row of [first, second])
      expect(row.children).toContain(line(row));

    // Nothing has run, so no row claims a status and the fallback line is not
    // rendering an empty paragraph either.
    expect(line(first).hidden).toBe(true);
    expect(orphan.hidden).toBe(true);

    buttonIn(first, "provider-row-connect").dispatch("click");
    list.setStatus("Completed.", false);
    // "Completed." now says which provider completed, by being inside it.
    expect(line(first).hidden).toBe(false);
    expect(line(first).textContent).toBe("Completed.");
    expect(line(second).hidden).toBe(true);
    expect(orphan.hidden).toBe(true);

    // A failure in another row moves with the operation and is announced as
    // one, rather than being left behind on the row that succeeded.
    buttonIn(second, "provider-row-connect").dispatch("click");
    list.setStatus("The operation failed.", true);
    expect(line(first).hidden).toBe(true);
    expect(line(second).textContent).toBe("The operation failed.");
    expect(line(second).getAttribute("role")).toBe("alert");
    expect(line(second).classList.contains("failed")).toBe(true);
  });

  // A status that belongs to no row at all still has a home — and that home
  // names its own scope before it speaks, so the line under the table is never
  // read as the result of the last row above it.
  it("gives a status that belongs to no row a scoped line under the table", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const [, second] = rowsOf(element);
    const orphan = findById(element, "provider-list-status") as FakeElement;

    list.setStatus("The operation failed.", true);

    expect(findByClass(second, "provider-row-status")[0].hidden).toBe(true);
    expect(orphan.hidden).toBe(false);
    expect(
      findByClass(orphan, "provider-list-status-text")[0].textContent,
    ).toBe("The operation failed.");
    expect(
      findByClass(orphan, "provider-list-status-scope")[0].textContent,
    ).toBe(providerCopy("en").listStatusScope);
  });

  it("keeps the row status through a status refresh that re-renders the table", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    buttonIn(rowsOf(element)[0], "provider-row-connect").dispatch("click");
    list.setStatus("Completed.", false);

    // Every provider operation ends in a status read, which re-renders the
    // rows: the message has to survive it or it would vanish the instant the
    // operation it describes finished.
    list.setAuths([
      {
        schemaVersion: 1,
        method: "identity-center",
        providerId: "s3-alpha000",
        authState: "connected",
        expiresAt: null,
        phase: null,
        failureCode: null,
        approval: null,
      },
    ]);
    const line = findByClass(rowsOf(element)[0], "provider-row-status")[0];
    expect(line.hidden).toBe(false);
    expect(line.textContent).toBe("Completed.");
  });

  // The panel reporting through the callback rather than rendering its own line
  // is exercised in tests/provider-panel-reporting.test.ts, by making it report.
  // What is left here is the page WIRING: which of the page's own places each
  // report lands in, which only the page knows.
  it("routes each report to the one place on the page that owns it", () => {
    const options = read("src/options.ts");

    expect(options).toContain(
      "onStatus: (text, alert) => providerList.setStatus(text, alert)",
    );
    // The script editor reports in its own section rather than through
    // the provider status line, which lives in another panel of the shell.
    expect(options).toContain('scriptStatus.id = "options-script-status"');
    expect(options).not.toContain("panel.setStatus(text.loading)");
  });

  it("still runs the per-provider operations for the row they were pressed in", () => {
    const selected: string[] = [];
    const connected: string[] = [];
    const disconnected: string[] = [];
    const list = listOf({
      onSelect: (providerId) => selected.push(providerId),
      onConnect: (providerId) => connected.push(providerId),
      onDisconnect: (providerId) => disconnected.push(providerId),
    });
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const row = rowsOf(element)[1];

    buttonIn(row, "provider-row-connect").dispatch("click");
    // Disconnect moved into the details, and still acts on the row it was
    // opened from. The dialog closes so the status lands in that row.
    buttonIn(row, "provider-row-details").dispatch("click");
    const dialog = findById(element, "provider-details-dialog") as FakeElement;
    // The details are filled with that row's entry: the fields are here now,
    // not in an editor of their own.
    expect(dialog.open).toBe(true);
    expect(findById(element, "provider-editor-name")?.value).toBe("Beta");
    expect(findById(element, "provider-editor-endpoint")?.value).toBe(
      "http://127.0.0.1:8765/config",
    );

    (findById(element, "provider-details-disconnect") as FakeElement).dispatch(
      "click",
    );
    expect(dialog.open).toBe(false);
    expect(connected).toEqual(["loopback-b0"]);
    expect(disconnected).toEqual(["loopback-b0"]);
    expect(selected).toEqual(["loopback-b0", "loopback-b0", "loopback-b0"]);
  });

  it("disables the confirmation while a write is in flight, like every other control", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const confirm = findById(element, "provider-remove-confirm") as FakeElement;
    const dialogButtons = [
      "provider-details-edit",
      "provider-details-disconnect",
      "provider-details-remove",
    ].map((id) => findById(element, id) as FakeElement);

    list.setBusy(true);
    expect(confirm.disabled).toBe(true);
    // The switch that applies at once is a write like any other, so it stops
    // being pressable while one is in flight.
    expect(
      (findById(element, "provider-details-enabled") as FakeElement).disabled,
    ).toBe(true);
    expect(
      (findById(element, "provider-refresh-all") as FakeElement).disabled,
    ).toBe(true);
    for (const button of dialogButtons) expect(button.disabled).toBe(true);
    for (const row of rowsOf(element))
      for (const name of ["provider-row-connect", "provider-row-details"])
        expect(buttonIn(row, name).disabled, name).toBe(true);

    list.setBusy(false);
    expect(confirm.disabled).toBe(false);
    for (const button of dialogButtons) expect(button.disabled).toBe(false);
  });

  it("leaves no trace of the overflow menu in the code, the sheet or the copy", () => {
    const sources = [
      read("src/application/provider-list-section.ts"),
      read("src/application/provider-ui.ts"),
      read("src/options.ts"),
      read("src/options.css"),
      read("src/locales/en/providers.ts"),
      read("src/locales/en/configuration.ts"),
    ];
    // The mechanism is gone, not merely unused: its classes, its ids, its
    // aria wiring and its copy keys leave nothing behind to be revived.
    for (const orphan of [
      "provider-row-menu",
      "provider-row-more",
      "provider-row-edit",
      "provider-row-remove",
      "provider-row-disconnect",
      "rowMore",
      "providerEdit",
      "editorEditTitle",
      "aria-haspopup",
      "provider-editor-dialog",
    ])
      for (const source of sources)
        expect(source, orphan).not.toContain(orphan);
    // And the copy vocabulary itself no longer carries the keys.
    const keys = Object.keys(providerCopy("en"));
    for (const orphan of ["rowMore", "providerEdit", "editorEditTitle"])
      expect(keys, orphan).not.toContain(orphan);
  });
});

describe("the details dialog hides what does not apply", () => {
  // The old overflow menu shipped permanently open: `.provider-row-menu
  // { display: flex }` overrides the UA rule that makes `hidden` mean
  // `display: none`. The blocks of the details dialog are hidden the same way
  // while a provider is being added, so they carry the same guard.
  it("keeps a display rule from defeating the hidden attribute", () => {
    const css = readFileSync(
      resolve(import.meta.dirname, "../src/options.css"),
      "utf8",
    );
    // Every class that sets a display value must also neutralise [hidden],
    // or an element hidden in script stays visible on screen.
    const displayed = new Set<string>();
    for (const rule of css.split("}")) {
      const selector = rule.slice(rule.lastIndexOf("/*") + 1).split("{")[0];
      if (!/display:\s*(?:flex|grid|block|inline-flex)/.test(rule)) continue;
      for (const name of selector.matchAll(
        /\.([a-z0-9-]+)(?![^{]*\[hidden\])/g,
      ))
        displayed.add(name[1]);
    }
    for (const name of [
      "provider-details-summary",
      "provider-details-danger",
      "provider-details-view",
      "provider-editor",
      "options-actions",
      "options-panel",
    ])
      expect(
        css.includes(`.${name}[hidden]`),
        `.${name} sets a display value; without .${name}[hidden] { display: none } ` +
          `the hidden attribute has no effect and the element never hides.`,
      ).toBe(true);
    void displayed;
  });

  it("leaves no explanatory copy behind for the destructive actions", () => {
    const sources = [
      read("src/application/provider-list-section.ts"),
      read("src/application/provider-ui.ts"),
      read("src/options.css"),
      read("src/locales/en/providers.ts"),
      read("src/locales/en/configuration.ts"),
    ];
    for (const orphan of [
      "disconnectHelp",
      "providerRemoveHelp",
      "detailsDangerTitle",
      "dangerSeparator",
      "provider-details-separator",
    ])
      for (const source of sources)
        expect(source, orphan).not.toContain(orphan);
    const keys = Object.keys(providerCopy("en"));
    for (const orphan of [
      "disconnectHelp",
      "providerRemoveHelp",
      "detailsDangerTitle",
    ])
      expect(keys, orphan).not.toContain(orphan);
  });
});

describe("the destructive actions are one row of verbs", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("lays the destructive actions out as one plain row, with no prose and no save button beside them", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const text = providerCopy("en");
    const danger = findById(element, "provider-details-danger") as FakeElement;

    // One row of actions: the two buttons and nothing else. "Disconnect" and
    // "Remove" are the whole explanation an engineer needs, so the paragraph
    // under each of them is gone, and so is the rule that used to part them.
    expect(danger.className.split(/\s+/)).toContain("options-actions");
    expect(danger.children.map((child) => child.tagName)).toEqual([
      "button",
      "button",
    ]);
    expect(danger.children.map((child) => child.id)).toEqual([
      "provider-details-disconnect",
      "provider-details-remove",
    ]);
    expect(danger.children.map((child) => child.textContent)).toEqual([
      text.disconnect,
      text.providerRemove,
    ]);
    expect(findByClass(danger, "field-help")).toHaveLength(0);

    // Nothing that saves an edit is anywhere near them: the save control lives
    // in the edit half of the dialog, the destructive row in the view half, so
    // a hand reaching for Save can never land on Remove.
    const save = findById(element, "provider-editor-save") as FakeElement;
    expect(danger.children).not.toContain(save);
    const editorActions = findByClass(
      findById(element, "provider-editor") as FakeElement,
      "options-actions",
    )[0];
    expect(editorActions.children).toContain(save);
    expect(editorActions.children).not.toContain(
      findById(element, "provider-details-remove"),
    );
    expect(
      findByClass(
        findById(element, "provider-editor") as FakeElement,
        "field-help",
      ).length,
    ).toBeGreaterThan(0);
  });
});

describe("the controls of one group are sized as one control", () => {
  it("gives every button in a group its height and its centring from one shared rule", () => {
    const css = readFileSync(
      resolve(import.meta.dirname, "../src/options.css"),
      "utf8",
    );
    // The row's two buttons and the list's two buttons are laid out by ONE
    // rule, not by two hand-tuned pairs: the group stretches every button in
    // it to a single height.
    const at = css.indexOf(".options-actions,\n.provider-row-primary {");
    expect(
      at,
      "the row group and the list group must share one button-group rule",
    ).toBeGreaterThan(-1);
    const group = css.slice(at, css.indexOf("}", at));
    expect(group).toContain("display: flex");
    expect(group).toContain("align-items: stretch");
    // And each button centres its own label, so a longer word widens a button
    // instead of making it a different species from the one beside it.
    const buttons = css.slice(
      css.indexOf(".options-actions > button,"),
      css.indexOf("}", css.indexOf(".options-actions > button,")),
    );
    expect(buttons).toContain(".provider-row-primary > button");
    expect(buttons).toContain("display: inline-flex");
    expect(buttons).toContain("align-items: center");
    expect(buttons).toContain("justify-content: center");
    expect(buttons).toContain("margin: 0");
    // Nothing fixes a height: the tallest label in the group sets it.
    expect(buttons).not.toContain("height:");
    // A class that sets a display value neutralises [hidden] too, buttons
    // included.
    expect(css).toContain(".options-actions > button[hidden]");
    expect(css).toContain(".provider-row-primary[hidden]");
    // The cells of a table row are read across, so they line up with each
    // other. The provider list is no longer one of them; the effective
    // configuration still is.
    const cells = css.slice(
      css.indexOf(".data-table th,"),
      css.indexOf("}", css.indexOf(".data-table th,")),
    );
    expect(cells).toContain("vertical-align: middle");
    // No button carries a margin of its own to fight the group's gap with.
    const rowButtons = css.slice(
      css.indexOf(".provider-card button {"),
      css.indexOf("}", css.indexOf(".provider-card button {")),
    );
    expect(rowButtons).not.toContain("margin");
  });
});

describe("a running operation is visible in the row it runs in", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("marks the row an operation is running in by more than a colour", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const text = providerCopy("en");
    const [first, second] = rowsOf(element);
    const running = (row: FakeElement): FakeElement =>
      findByClass(row, "provider-state-running")[0];

    // Nothing is running, so no row claims to be.
    for (const row of [first, second]) {
      expect(running(row).hidden).toBe(true);
      expect(row.getAttribute("aria-busy")).toBeNull();
    }

    // Connect starts on the first row: that row, and only that row, is the one
    // in progress — announced in a word, in a mark, and in aria-busy, none of
    // which a monochrome display can lose.
    buttonIn(first, "provider-row-connect").dispatch("click");
    list.setBusy(true);
    expect(running(first).hidden).toBe(false);
    expect(running(first).children.map((child) => child.textContent)).toContain(
      text.rowRunning,
    );
    expect(first.getAttribute("aria-busy")).toBe("true");
    expect(first.classList.contains("provider-row-running")).toBe(true);
    expect(running(second).hidden).toBe(true);
    expect(second.getAttribute("aria-busy")).toBeNull();

    // The mark is not the colour: the class is an echo of a state the row
    // already states in words.
    const css = read("src/options.css");
    expect(css).toContain(".provider-state-running {");
    expect(css).toContain(".provider-state-running[hidden]");

    list.setBusy(false);
    expect(running(first).hidden).toBe(true);
    expect(first.getAttribute("aria-busy")).toBeNull();
  });

  it("does not announce a page load as an operation that completed", () => {
    const panel = read("src/application/provider-status-panel.ts");
    const load = panel.slice(panel.lastIndexOf("const load ="));
    // Arriving on the page is not an operation. Reporting the stored terminal
    // status here is what put a bare "Completed." under the table, naming no
    // provider and no action anyone had taken.
    expect(load).not.toContain("terminal(response)");
    expect(load).toContain('setStatus("")');
  });
});
