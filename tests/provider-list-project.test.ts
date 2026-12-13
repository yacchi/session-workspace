import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import {
  CONNECTED_ACCOUNTS_URL,
  PROJECT_PORTAL_URL,
  PROJECT_SIGN_IN_URL,
} from "../src/domain/project-entry";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type { ProviderRefreshSummary } from "../src/shared/provider-integration-messages";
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

const textOf = (element: FakeElement): string =>
  [element.textContent ?? "", ...element.children.map(textOf)].join(" ");

const project = (enabled = true): ProviderEntry => ({
  id: "projects",
  name: "Sample Project",
  kind: "project",
  enabled,
});

const loopbackHoldingProjectsId = (): ProviderEntry => ({
  id: "projects",
  name: "Legacy",
  kind: "loopback",
  enabled: true,
  endpoint: "http://127.0.0.1:8765/config",
});

const settingsWith = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

const refreshOf = (
  overrides: Partial<ProviderRefreshSummary>,
): ProviderRefreshSummary => ({
  schemaVersion: 1,
  providerId: "projects",
  lastAttemptAt: 2,
  lastOutcome: "failed",
  lastSuccessAt: 1,
  lastFailureCode: "PROJECT_SIGNED_OUT",
  ...overrides,
});

const signedOut = refreshOf({});
const connected = refreshOf({
  lastOutcome: "ok",
  lastSuccessAt: 1,
  lastFailureCode: null,
});

const flush = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

const listOf = (
  overrides: Partial<Parameters<typeof createProviderListSection>[0]> = {},
) =>
  createProviderListSection({
    locale: "en",
    onSave: async () => defaultProviderIntegrationSettings(),
    ...overrides,
  });

const rowOf = (element: FakeElement): FakeElement =>
  findById(element, "provider-list-entries")?.children[0] as FakeElement;

const openAddEditor = (element: FakeElement): void => {
  (findById(element, "provider-add") as FakeElement).dispatch("click");
};

const kindOption = (element: FakeElement, value: string): FakeElement => {
  const select = findById(element, "provider-editor-kind") as FakeElement;
  return select.options.find((option) => option.value === value) as FakeElement;
};

const summaryValue = (element: FakeElement, term: string): FakeElement => {
  const summary = findById(element, "provider-details-summary") as FakeElement;
  const index = summary.children.findIndex(
    (child) => child.tagName === "dt" && child.textContent === term,
  );
  return summary.children[index + 1];
};

const anchorsOf = (element: FakeElement): FakeElement[] => {
  const anchors: FakeElement[] = [];
  for (const child of element.children) {
    if (child.tagName === "a") anchors.push(child);
    anchors.push(...anchorsOf(child));
  }
  return anchors;
};

const expectExternalLink = (link: FakeElement, href: string): void => {
  const anchor = link as FakeElement & {
    href: string;
    target: string;
    rel: string;
  };
  expect(link.tagName).toBe("a");
  expect(anchor.href).toBe(href);
  expect(anchor.target).toBe("_blank");
  expect(anchor.rel).toBe("noopener noreferrer");
};

describe("A project provider is offered, shown and signed in from the options page", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it('offers the project kind only while the id "projects" is free', () => {
    const free = listOf();
    const freeElement = asFake(free.element);
    free.setSettings(settingsWith([]));
    openAddEditor(freeElement);
    expect(kindOption(freeElement, "project").disabled).toBe(false);
    expect(kindOption(freeElement, "project").hidden).toBe(false);

    const taken = listOf();
    const takenElement = asFake(taken.element);
    taken.setSettings(settingsWith([loopbackHoldingProjectsId()]));
    openAddEditor(takenElement);
    expect(kindOption(takenElement, "project").disabled).toBe(true);
    expect(kindOption(takenElement, "project").hidden).toBe(true);
  });

  it("uses the fixed project name, hides its name field and fetches once after saving", async () => {
    const saved: ProviderEntry[][] = [];
    const refreshes: string[] = [];
    let settled = 0;
    const list = listOf({
      onSave: async (providers) => {
        saved.push(providers);
        return settingsWith(providers);
      },
      onRefreshProvider: async (providerId) => {
        refreshes.push(providerId);
        return { ok: false, text: "Could not fetch" };
      },
      onRefreshSettled: () => {
        settled += 1;
      },
    });
    const element = asFake(list.element);
    list.setSettings(settingsWith([]));
    openAddEditor(element);
    const name = findById(element, "provider-editor-name") as FakeElement;
    const kind = findById(element, "provider-editor-kind") as FakeElement;
    kind.value = "project";
    kind.dispatch("change");
    expect(
      findByClass(element, "options-field").find((field) =>
        findById(field, "provider-editor-name"),
      )?.hidden,
    ).toBe(true);
    name.value = "Typed";
    (findById(element, "provider-editor-save") as FakeElement).dispatch(
      "click",
    );
    await flush();
    await flush();

    expect(saved).toEqual([
      [
        {
          id: "projects",
          name: "AWS projects",
          kind: "project",
          enabled: true,
        },
      ],
    ]);
    expect(refreshes).toEqual(["projects"]);
    expect(settled).toBe(1);
    const status = findByClass(rowOf(element), "provider-row-status")[0];
    expect(status.textContent).toBe("Could not fetch");
    expect(status.getAttribute("role")).toBe("alert");
    expect(status.classList.contains("failed")).toBe(true);
  });

  it("shows the sign-in link and portal link with safe external-link attributes", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsWith([project()]));
    list.setRefreshes([signedOut]);
    const row = rowOf(element);
    const signIn = findByClass(row, "provider-row-sign-in")[0];
    expectExternalLink(signIn, PROJECT_SIGN_IN_URL);
    expect(findByClass(row, "provider-row-sign-in")[0].tagName).toBe("a");
    expect(findByClass(row, "provider-row-connect")).toHaveLength(0);

    findByClass(row, "provider-row-details")[0].dispatch("click");
    const portal = summaryValue(element, providerCopy("en").portal);
    expect(portal.textContent).toBe("");
    expect(portal.children).toHaveLength(1);
    expectExternalLink(portal.children[0], PROJECT_PORTAL_URL);
    const state = summaryValue(element, providerCopy("en").columnAuth);
    expect(state.children.map((child) => child.tagName)).toEqual([
      "#text",
      "#text",
      "a",
    ]);
    expectExternalLink(state.children[2], PROJECT_SIGN_IN_URL);
    const target = summaryValue(element, providerCopy("en").columnTarget);
    expect(target.textContent).toBe(CONNECTED_ACCOUNTS_URL);
    expect(target.children).toHaveLength(0);
    for (const link of anchorsOf(element)) {
      const anchor = link as FakeElement & {
        target: string;
        rel: string;
      };
      expect(anchor.target).toBe("_blank");
      expect(anchor.rel).toBe("noopener noreferrer");
    }
  });

  it("shows not fetched before a project has ever fetched and has no sign-in link then", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsWith([project()]));
    const row = rowOf(element);
    expect(findByClass(row, "provider-state-not-fetched")).toHaveLength(1);
    expect(textOf(row)).toContain("Not fetched yet");
    expect(findByClass(row, "provider-row-sign-in")).toHaveLength(0);
  });

  it("does not fetch when saving is refused, enabling a project, or adding loopback", async () => {
    const refusedRefreshes: string[] = [];
    const refused = listOf({
      onSave: async () => null,
      onRefreshProvider: async (id) => {
        refusedRefreshes.push(id);
        return { ok: true, text: "Fetched" };
      },
    });
    const refusedElement = asFake(refused.element);
    refused.setSettings(settingsWith([]));
    openAddEditor(refusedElement);
    (findById(refusedElement, "provider-editor-kind") as FakeElement).value =
      "project";
    (findById(refusedElement, "provider-editor-kind") as FakeElement).dispatch(
      "change",
    );
    (findById(refusedElement, "provider-editor-save") as FakeElement).dispatch(
      "click",
    );
    await flush();
    expect(refusedRefreshes).toEqual([]);

    const enabledRefreshes: string[] = [];
    const enabled = listOf({
      onSave: async (providers) => settingsWith(providers),
      onRefreshProvider: async (id) => {
        enabledRefreshes.push(id);
        return { ok: true, text: "Fetched" };
      },
    });
    const enabledElement = asFake(enabled.element);
    enabled.setSettings(settingsWith([project(false)]));
    findByClass(rowOf(enabledElement), "provider-row-enable")[0].dispatch(
      "click",
    );
    await flush();
    expect(enabledRefreshes).toEqual([]);

    const loopbackSaved: ProviderEntry[][] = [];
    const loopbackRefreshes: string[] = [];
    const loopback = listOf({
      onSave: async (providers) => {
        loopbackSaved.push(providers);
        return settingsWith(providers);
      },
      onRefreshProvider: async (id) => {
        loopbackRefreshes.push(id);
        return { ok: true, text: "Fetched" };
      },
    });
    const loopbackElement = asFake(loopback.element);
    loopback.setSettings(settingsWith([]));
    openAddEditor(loopbackElement);
    const loopbackKind = findById(
      loopbackElement,
      "provider-editor-kind",
    ) as FakeElement;
    loopbackKind.value = "loopback";
    loopbackKind.dispatch("change");
    (findById(loopbackElement, "provider-editor-name") as FakeElement).value =
      "Local";
    (
      findById(loopbackElement, "provider-editor-endpoint") as FakeElement
    ).value = "http://127.0.0.1:8765/config";
    (findById(loopbackElement, "provider-editor-save") as FakeElement).dispatch(
      "click",
    );
    await flush();
    expect(loopbackSaved).toHaveLength(1);
    expect(loopbackRefreshes).toEqual([]);
  });

  it("rejects a blank loopback name after switching away from project", async () => {
    const saved: ProviderEntry[][] = [];
    const list = listOf({
      onSave: async (providers) => {
        saved.push(providers);
        return settingsWith(providers);
      },
    });
    const element = asFake(list.element);
    list.setSettings(settingsWith([]));
    openAddEditor(element);
    const kind = findById(element, "provider-editor-kind") as FakeElement;
    kind.value = "project";
    kind.dispatch("change");
    kind.value = "loopback";
    kind.dispatch("change");
    const nameWrapper = findByClass(element, "options-field").find((field) =>
      findById(field, "provider-editor-name"),
    ) as FakeElement;
    expect(nameWrapper.hidden).toBe(false);
    (findById(element, "provider-editor-loopback") as FakeElement).value =
      "http://127.0.0.1:8765/config";
    (findById(element, "provider-editor-save") as FakeElement).dispatch(
      "click",
    );
    await flush();
    expect(saved).toHaveLength(0);
    expect(
      (findById(element, "provider-editor-name-error") as FakeElement)
        .textContent,
    ).not.toBe("");
  });

  it("links an Identity Center target only for its start URL and keeps invalid URLs plain", () => {
    const s3: ProviderEntry = {
      id: "s3-example",
      name: "Example",
      kind: "s3",
      sources: ["identity-center", "s3"],
      enabled: true,
      region: "ap-northeast-1",
      bucket: "example-config-bucket",
      key: "config.json",
      awsDeployment: {
        kind: "identity-center",
        startUrl: "https://example.awsapps.com/start",
        oidcRegion: "ap-northeast-1",
      },
      fetchIdentity: null,
      derivedFrom: null,
    };
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsWith([s3]));
    findByClass(rowOf(element), "provider-row-details")[0].dispatch("click");
    const target = summaryValue(element, providerCopy("en").columnTarget);
    expect(target.children.map((child) => child.tagName)).toEqual([
      "a",
      "#text",
      "#text",
    ]);
    expectExternalLink(target.children[0], s3.awsDeployment.startUrl);
    expect(target.children[1].textContent).toBe(" · ");
    expect(target.children[2].textContent).toBe(
      "s3://example-config-bucket/config.json",
    );
    const start = summaryValue(element, providerCopy("en").startUrl);
    expect(start.textContent).toBe("");
    expect(start.children).toHaveLength(1);
    expectExternalLink(start.children[0], s3.awsDeployment.startUrl);

    const invalid = {
      ...s3,
      awsDeployment: {
        ...s3.awsDeployment,
        startUrl: "http://example.awsapps.com/start",
      },
    };
    const invalidList = listOf();
    const invalidElement = asFake(invalidList.element);
    invalidList.setSettings(settingsWith([invalid]));
    findByClass(rowOf(invalidElement), "provider-row-details")[0].dispatch(
      "click",
    );
    const invalidStart = summaryValue(
      invalidElement,
      providerCopy("en").startUrl,
    );
    expect(invalidStart.textContent).toBe(invalid.awsDeployment.startUrl);
    expect(invalidStart.children).toHaveLength(0);
  });

  it("uses the fixed name everywhere and does not offer project editing", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsWith([project()]));
    const row = rowOf(element);
    expect(textOf(row)).not.toContain("Sample Project");
    expect(textOf(row)).toContain("AWS projects");
    findByClass(row, "provider-row-details")[0].dispatch("click");
    expect(textOf(element)).not.toContain("Sample Project");
    expect(
      (findById(element, "provider-details-edit") as FakeElement).hidden,
    ).toBe(true);
    expect(
      (
        findById(element, "provider-details-remove") as FakeElement
      ).getAttribute("aria-label"),
    ).toBe("Remove: AWS projects");
    (findById(element, "provider-details-remove") as FakeElement).dispatch(
      "click",
    );
    expect(findById(element, "provider-remove-message")?.textContent).toBe(
      'Remove the provider "AWS projects"? Its authorization and its fetched data are removed with it.',
    );
  });

  it("has no sign-in button or anchor for connected and not-fetched cards", () => {
    for (const refresh of [connected, undefined]) {
      const list = listOf();
      const element = asFake(list.element);
      list.setSettings(settingsWith([project()]));
      if (refresh) list.setRefreshes([refresh]);
      const row = rowOf(element);
      expect(findByClass(row, "provider-row-sign-in")).toHaveLength(0);
      expect(
        row
          .querySelectorAll("button")
          .filter((button) =>
            button.className.includes("provider-row-sign-in"),
          ),
      ).toHaveLength(0);
    }
  });
});
