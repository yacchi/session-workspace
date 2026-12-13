import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { failureText, providerCopy } from "../src/application/provider-ui";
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

const detailsIn = (row: FakeElement): FakeElement =>
  findByClass(row, "provider-row-details")[0];

const settled = async (): Promise<void> => {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
};

// Loopback providers throughout: committing an S3 edit resolves a bucket
// region and requests a host permission over the network, neither of which
// this dialog's behaviour depends on.
const alpha = (): ProviderEntry => ({
  id: "loopback-alpha",
  name: "Alpha",
  kind: "loopback",
  enabled: true,
  endpoint: "http://127.0.0.1:8001/config",
});

const beta = (): ProviderEntry => ({
  id: "loopback-beta",
  name: "Beta",
  kind: "loopback",
  enabled: false,
  endpoint: "http://127.0.0.1:8002/config",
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

interface Surface {
  list: ReturnType<typeof createProviderListSection>;
  element: FakeElement;
  saved: ProviderEntry[][];
  dialog: FakeElement;
  view: FakeElement;
  editor: FakeElement;
  edit: FakeElement;
  save: FakeElement;
  cancel: FakeElement;
  enabled: FakeElement;
  name: FakeElement;
}

const surface = (): Surface => {
  const saved: ProviderEntry[][] = [];
  const list = listOf({
    onSave: async (providers) => {
      saved.push(providers);
      return { ...twoProviders(), providers };
    },
  });
  const element = asFake(list.element);
  list.setSettings(twoProviders());
  return {
    list,
    element,
    saved,
    dialog: findById(element, "provider-details-dialog") as FakeElement,
    view: findById(element, "provider-details-view") as FakeElement,
    editor: findById(element, "provider-editor") as FakeElement,
    edit: findById(element, "provider-details-edit") as FakeElement,
    save: findById(element, "provider-editor-save") as FakeElement,
    cancel: findById(element, "provider-editor-cancel") as FakeElement,
    enabled: findById(element, "provider-details-enabled") as FakeElement,
    name: findById(element, "provider-editor-name") as FakeElement,
  };
};

describe("The details dialog is a view of a provider with a way into editing it", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("opens in the view, with the editor put away until it is asked for", () => {
    const ui = surface();
    const text = providerCopy("en");

    detailsIn(rowsOf(ui.element)[0]).dispatch("click");

    expect(ui.dialog.open).toBe(true);
    // What the provider is, not a form pre-filled with the same facts.
    expect(ui.view.hidden).toBe(false);
    expect(ui.editor.hidden).toBe(true);
    expect(findById(ui.element, "provider-details-summary")?.hidden).toBe(
      false,
    );
    // One explicit way in, and it names the provider it would change.
    expect(ui.edit.tagName).toBe("button");
    expect(ui.edit.textContent).toBe(text.detailsEdit);
    expect(ui.edit.getAttribute("aria-label")).toContain("Alpha");

    ui.edit.dispatch("click");
    expect(ui.view.hidden).toBe(true);
    expect(ui.editor.hidden).toBe(false);
    // Still one dialog, still open: switching halves is not closing anything.
    expect(ui.dialog.open).toBe(true);
  });

  it("applies Enabled the moment it is switched, without a save", async () => {
    const ui = surface();

    detailsIn(rowsOf(ui.element)[0]).dispatch("click");
    // It shows the state it controls, and it lives in the view rather than
    // among the fields of the form.
    expect(ui.enabled.type).toBe("checkbox");
    expect(ui.enabled.checked).toBe(true);
    expect(findById(ui.view, "provider-details-enabled")).not.toBeNull();
    expect(findById(ui.editor, "provider-details-enabled")).toBeNull();

    ui.enabled.checked = false;
    ui.enabled.dispatch("change");
    await settled();

    // The list was written with exactly that one change, and nothing else was
    // pressed to make it happen.
    expect(ui.saved).toHaveLength(1);
    expect(ui.saved[0].map((entry) => [entry.id, entry.enabled])).toEqual([
      ["loopback-alpha", false],
      ["loopback-beta", false],
    ]);
    // The dialog stays where it was: a switch is not a way out of a screen.
    expect(ui.dialog.open).toBe(true);
    expect(ui.view.hidden).toBe(false);
    // And the row it belongs to says the change went through.
    const status = findByClass(rowsOf(ui.element)[0], "provider-row-status")[0];
    expect(status.hidden).toBe(false);
    expect(status.textContent).toBe(providerCopy("en").success);
  });

  it("puts the switch back when the write it started is refused", async () => {
    const list = listOf({ onSave: async () => null });
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const enabled = findById(
      element,
      "provider-details-enabled",
    ) as FakeElement;

    detailsIn(rowsOf(element)[0]).dispatch("click");
    enabled.checked = false;
    enabled.dispatch("change");
    await settled();

    // Nothing was stored, so the switch goes back to describing the state the
    // provider is actually in rather than a state nobody saved.
    expect(enabled.checked).toBe(true);
    const status = findByClass(rowsOf(element)[0], "provider-row-status")[0];
    // A refusal names something. A bare "The operation failed." leaves the
    // reader with no term to search for, which is why every failure on this
    // surface now goes through failureText.
    expect(status.textContent).toBe(
      failureText(providerCopy("en"), "PROVIDER_SAVE_REFUSED"),
    );
    expect(status.classList.contains("failed")).toBe(true);
  });

  it("never drops an unsaved edit silently, whether it is cancelled or escaped", () => {
    const ui = surface();
    const text = providerCopy("en");
    const discard = findById(
      ui.element,
      "provider-discard-dialog",
    ) as FakeElement;
    const keep = findById(ui.element, "provider-discard-keep") as FakeElement;
    const confirm = findById(
      ui.element,
      "provider-discard-confirm",
    ) as FakeElement;

    detailsIn(rowsOf(ui.element)[0]).dispatch("click");
    ui.edit.dispatch("click");
    ui.name.value = "Renamed";

    // Cancel asks rather than dropping what was typed.
    ui.cancel.dispatch("click");
    expect(discard.open).toBe(true);
    expect(discard.modal).toBe(true);
    expect(discard.getAttribute("aria-describedby")).toBe(
      "provider-discard-message",
    );
    expect(findById(ui.element, "provider-discard-message")?.textContent).toBe(
      text.discardMessage,
    );
    // The safe answer is the one under the initial focus.
    expect(keep.focused).toBeGreaterThan(0);
    expect(ui.editor.hidden).toBe(false);

    // Keeping the edit leaves everything exactly as it was.
    keep.dispatch("click");
    expect(discard.open).toBe(false);
    expect(ui.editor.hidden).toBe(false);
    expect(ui.name.value).toBe("Renamed");
    expect(ui.saved).toEqual([]);

    // Escape on the dialog takes the same route: the draft is worth a
    // question, so the cancel is intercepted rather than closing over it.
    let prevented = false;
    ui.dialog.dispatch("cancel", {
      preventDefault: () => {
        prevented = true;
      },
    });
    expect(prevented).toBe(true);
    expect(discard.open).toBe(true);
    expect(ui.dialog.open).toBe(true);

    // Only the explicit discard drops it, and it drops it back to the view.
    confirm.dispatch("click");
    expect(discard.open).toBe(false);
    expect(ui.view.hidden).toBe(false);
    expect(ui.editor.hidden).toBe(true);
    expect(ui.name.value).toBe("Alpha");
    expect(ui.saved).toEqual([]);
  });

  it("leaves an untouched edit without asking anything", () => {
    const ui = surface();
    const discard = findById(
      ui.element,
      "provider-discard-dialog",
    ) as FakeElement;

    detailsIn(rowsOf(ui.element)[0]).dispatch("click");
    ui.edit.dispatch("click");
    ui.cancel.dispatch("click");

    // Nothing was typed, so there is nothing to lose and nothing to ask.
    expect(discard.open).toBe(false);
    expect(ui.view.hidden).toBe(false);
    expect(ui.editor.hidden).toBe(true);

    // Escape with a clean editor closes the dialog as it always did.
    ui.edit.dispatch("click");
    let prevented = false;
    ui.dialog.dispatch("cancel", {
      preventDefault: () => {
        prevented = true;
      },
    });
    expect(prevented).toBe(false);
    expect(discard.open).toBe(false);
  });

  it("keeps focus with the operator across every switch between the halves", () => {
    const ui = surface();
    const row = rowsOf(ui.element)[0];
    const details = detailsIn(row);

    details.dispatch("click");
    // The view is what the operator came for, so the dialog itself takes the
    // focus instead of a control inside it.
    expect(ui.dialog.focused).toBeGreaterThan(0);
    expect(ui.name.focused).toBe(0);

    // Into the edit: the half that just appeared takes the focus, so nothing
    // is left focused on something now hidden.
    ui.edit.dispatch("click");
    expect(ui.name.focused).toBe(1);

    // Back out of it: focus lands on the control that would take the operator
    // back in, not on the top of the dialog and not on a hidden field.
    ui.cancel.dispatch("click");
    expect(ui.edit.focused).toBe(1);

    // And out of the dialog entirely: the row's own button, which is where the
    // operator was before any of this.
    ui.dialog.close();
    expect(ui.dialog.open).toBe(false);
    expect(details.focused).toBe(1);

    // A dismissed discard question hands the focus back into the form it
    // interrupted rather than stranding it on a closed dialog.
    details.dispatch("click");
    ui.edit.dispatch("click");
    const before = ui.name.focused;
    ui.name.value = "Renamed";
    ui.cancel.dispatch("click");
    (findById(ui.element, "provider-discard-dialog") as FakeElement).close();
    expect(ui.name.focused).toBeGreaterThan(before);
  });

  it("still requires the naming confirmation before anything is removed", async () => {
    const ui = surface();
    const text = providerCopy("en");
    const remove = findById(
      ui.element,
      "provider-details-remove",
    ) as FakeElement;
    const confirmation = findById(
      ui.element,
      "provider-remove-dialog",
    ) as FakeElement;

    // The destructive actions are reachable from the view of this dialog and
    // from nowhere else: the row offers neither.
    for (const child of findByClass(
      rowsOf(ui.element)[0],
      "provider-row-primary",
    )[0].children)
      expect(child.className).not.toMatch(/remove|danger|disconnect/);
    detailsIn(rowsOf(ui.element)[0]).dispatch("click");
    expect(findById(ui.view, "provider-details-remove")).not.toBeNull();

    remove.dispatch("click");
    expect(ui.saved).toEqual([]);
    expect(confirmation.open).toBe(true);
    expect(findById(ui.element, "provider-remove-message")?.textContent).toBe(
      text.providerRemoveConfirm("Alpha"),
    );

    (findById(ui.element, "provider-remove-confirm") as FakeElement).dispatch(
      "click",
    );
    await settled();
    expect(ui.saved).toHaveLength(1);
    expect(ui.saved[0].map((entry) => entry.id)).toEqual(["loopback-beta"]);
  });

  it("saves an edit without touching the state the view owns", async () => {
    const ui = surface();
    const endpoint = findById(
      ui.element,
      "provider-editor-endpoint",
    ) as FakeElement;

    // Beta is disabled; editing its endpoint must not quietly switch it on
    // just because the editor no longer carries an Enabled field.
    detailsIn(rowsOf(ui.element)[1]).dispatch("click");
    ui.edit.dispatch("click");
    endpoint.value = "http://127.0.0.1:9999/config";
    ui.save.dispatch("click");
    await settled();

    expect(ui.saved).toHaveLength(1);
    const [, changed] = ui.saved[0];
    expect(changed.enabled).toBe(false);
    expect(changed.kind === "loopback" ? changed.endpoint : null).toBe(
      "http://127.0.0.1:9999/config",
    );
  });
});
