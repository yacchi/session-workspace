import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import type { AssignedAccount } from "../src/application/assigned-roles";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
} from "../src/domain/provider-integration";
import type { ProviderAuthSummary } from "../src/shared/provider-integration-messages";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

const asFake = (element: unknown): FakeElement => element as FakeElement;

const find = (element: FakeElement, id: string): FakeElement | null => {
  if (element.id === id) return element;
  for (const child of element.children) {
    const hit = find(child, id);
    if (hit) return hit;
  }
  return null;
};

const byId = (element: FakeElement, id: string): FakeElement => {
  const found = find(element, id);
  if (!found) throw new Error(`missing element #${id}`);
  return found;
};

const wrapperOf = (element: FakeElement, id: string): FakeElement => {
  const target = byId(element, id);
  const search = (node: FakeElement): FakeElement | null => {
    if (node.className === "options-field" && find(node, id) === target)
      return node;
    for (const child of node.children) {
      const hit = search(child);
      if (hit) return hit;
    }
    return null;
  };
  const wrapper = search(element);
  if (!wrapper) throw new Error(`no field around #${id}`);
  return wrapper;
};

const entry: ProviderEntry = {
  id: "s3-entry000",
  name: "Example",
  kind: "s3",
  enabled: true,
  sources: ["identity-center", "s3"],
  region: "us-east-1",
  bucket: "example-config-bucket",
  key: "roles.ini",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: { accountId: "210987654321", rolePatterns: ["ExampleRole"] },
  derivedFrom: null,
};

const accounts: AssignedAccount[] = [
  { accountId: "210987654321", accountName: "Example Main" },
  { accountId: "123456789012", accountName: "Example Other" },
];

const auth = (
  authState: "connected" | "not-connected",
): ProviderAuthSummary => ({
  schemaVersion: 1,
  providerId: entry.id,
  method: "identity-center",
  phase: null,
  approval: null,
  authState,
  expiresAt: null,
  failureCode: null,
  originsGranted: true,
});

const settle = async (): Promise<void> => {
  for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
};

const openedEntry = async (
  state: "connected" | "not-connected",
  roles: Record<string, string[]> = {},
): Promise<{ element: FakeElement; asked: string[] }> => {
  const asked: string[] = [];
  const list = createProviderListSection({
    locale: "en",
    onSave: async () => null,
    onListAssignedAccounts: async () => {
      asked.push("accounts");
      return accounts;
    },
    onListAssignedRoles: async (_providerId, accountId) => {
      asked.push(accountId);
      return roles[accountId] ?? [];
    },
  });
  const element = asFake(list.element);
  list.setSettings({
    ...defaultProviderIntegrationSettings(),
    providers: [entry],
  });
  list.setAuths([auth(state)]);
  const details = (function search(node: FakeElement): FakeElement | null {
    if (node.className.split(/\s+/).includes("provider-row-details"))
      return node;
    for (const child of node.children) {
      const hit = search(child);
      if (hit) return hit;
    }
    return null;
  })(element);
  details?.dispatch("click");
  await settle();
  return { element, asked };
};

describe("the editor of a provider that is connected", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("offers the assigned accounts by name and id, with the current one chosen", async () => {
    const { element } = await openedEntry("connected");

    const choice = byId(element, "provider-editor-ic-fetch-account-choice");
    expect(
      wrapperOf(element, "provider-editor-ic-fetch-account-choice").hidden,
    ).toBe(false);
    expect(choice.options.map((option) => option.textContent)).toContain(
      "Example Other (123456789012)",
    );
    expect(choice.value).toBe("210987654321");
    expect(wrapperOf(element, "provider-editor-ic-fetch-account").hidden).toBe(
      true,
    );
  });

  it("fills the account from the choice and offers that account's permission sets", async () => {
    const { element, asked } = await openedEntry("connected", {
      "123456789012": ["ExampleRole", "ExampleGroup"],
    });

    const choice = byId(element, "provider-editor-ic-fetch-account-choice");
    choice.value = "123456789012";
    choice.dispatch("change");
    await settle();

    expect(byId(element, "provider-editor-ic-fetch-account").value).toBe(
      "123456789012",
    );
    expect(asked).toContain("123456789012");
    const roles = byId(element, "provider-editor-ic-fetch-role-choice");
    expect(roles.options.map((option) => option.value)).toEqual([
      "",
      "ExampleRole",
      "ExampleGroup",
    ]);

    roles.value = "ExampleGroup";
    roles.dispatch("change");
    expect(byId(element, "provider-editor-ic-fetch-role").value).toBe(
      "ExampleGroup",
    );
  });

  it("still takes an account id typed by hand", async () => {
    const { element } = await openedEntry("connected");

    const choice = byId(element, "provider-editor-ic-fetch-account-choice");
    choice.value = "other";
    choice.dispatch("change");

    expect(wrapperOf(element, "provider-editor-ic-fetch-account").hidden).toBe(
      false,
    );
    const input = byId(element, "provider-editor-ic-fetch-account");
    input.value = "111111111111";
    input.dispatch("input");
    expect(choice.value).toBe("other");
    expect(input.value).toBe("111111111111");
  });

  it("shows an account that is not in the list as typed", async () => {
    const list = createProviderListSection({
      locale: "en",
      onSave: async () => null,
      onListAssignedAccounts: async () => accounts,
    });
    list.setSettings({
      ...defaultProviderIntegrationSettings(),
      providers: [
        {
          ...entry,
          fetchIdentity: { accountId: "111111111111", rolePatterns: ["A"] },
        } as ProviderEntry,
      ],
    });
    list.setAuths([auth("connected")]);
    const element = asFake(list.element);
    const row = (function search(node: FakeElement): FakeElement | null {
      if (node.className.split(/\s+/).includes("provider-row-details"))
        return node;
      for (const child of node.children) {
        const hit = search(child);
        if (hit) return hit;
      }
      return null;
    })(element);
    row?.dispatch("click");
    await settle();

    expect(byId(element, "provider-editor-ic-fetch-account-choice").value).toBe(
      "other",
    );
    expect(byId(element, "provider-editor-ic-fetch-account").value).toBe(
      "111111111111",
    );
  });
});

describe("the editor of a provider that is not connected", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("asks for nothing and leaves both fields as free text", async () => {
    const { element, asked } = await openedEntry("not-connected");

    expect(asked).toEqual([]);
    expect(
      wrapperOf(element, "provider-editor-ic-fetch-account-choice").hidden,
    ).toBe(true);
    expect(wrapperOf(element, "provider-editor-ic-fetch-account").hidden).toBe(
      false,
    );
    expect(
      wrapperOf(element, "provider-editor-ic-fetch-role-choice").hidden,
    ).toBe(true);
  });
});
