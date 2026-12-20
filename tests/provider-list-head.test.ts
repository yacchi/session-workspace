import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
} from "../src/domain/provider-integration";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

// Where the controls are is not a matter of taste once there are twenty
// providers: appended after the cards, the two actions an operator presses most
// often moved further down every time one was added.

beforeEach(installFakeDocument);
afterEach(removeFakeDocument);

const entry = (index: number): ProviderEntry =>
  ({
    id: `s3-${String(index).padStart(6, "0")}`,
    name: `Provider ${index}`,
    kind: "s3",
    enabled: true,
    sources: ["s3"],
    region: "ap-northeast-1",
    bucket: "config-bucket",
    key: `team/${index}.ini`,
    awsDeployment: {
      kind: "identity-center",
      startUrl: "https://example.awsapps.com/start",
      oidcRegion: "ap-northeast-1",
      accountId: "000000000000",
      roleName: "ConfigReader",
    },
  }) as unknown as ProviderEntry;

const flatten = (element: FakeElement, into: FakeElement[] = []) => {
  into.push(element);
  for (const child of element.children) flatten(child, into);
  return into;
};

const positionOf = (root: FakeElement, id: string): number =>
  flatten(root).findIndex((node) => node.id === id);

const sectionWith = (count: number) => {
  const section = createProviderListSection({
    locale: "en",
    onSave: async () => null,
  });
  section.setSettings({
    ...defaultProviderIntegrationSettings(),
    providers: Array.from({ length: count }, (_unused, index) => entry(index)),
  });
  return section.element as unknown as FakeElement;
};

describe("The controls that act on the whole list", () => {
  it("come before the cards, so their place does not depend on how many there are", () => {
    const root = sectionWith(20);

    const refreshAll = positionOf(root, "provider-refresh-all");
    const add = positionOf(root, "provider-add");
    const firstCard = flatten(root).findIndex((node) =>
      node.className.split(" ").includes("provider-cards"),
    );

    expect(refreshAll).toBeGreaterThan(-1);
    expect(add).toBeGreaterThan(-1);
    expect(firstCard).toBeGreaterThan(-1);
    expect(refreshAll).toBeLessThan(firstCard);
    expect(add).toBeLessThan(firstCard);
  });

  // The same distance from the top with one provider and with fifty.
  it("sits at the same depth however long the list is", () => {
    const withOne = positionOf(sectionWith(1), "provider-refresh-all");
    const withMany = positionOf(sectionWith(50), "provider-refresh-all");

    expect(withOne).toBe(withMany);
  });
});

describe("The list header and the Provider settings", () => {
  it("put the primary action last in the header row and keep settings out of the list", () => {
    const section = createProviderListSection({
      locale: "en",
      onSave: async () => null,
    });
    const root = section.element as unknown as FakeElement;
    const refreshAll = flatten(root).find(
      (node) => node.id === "provider-refresh-all",
    );
    const row = flatten(root).find((node) =>
      node.children.some((child) => child.id === "provider-refresh-all"),
    );
    expect(row?.children.map((child) => child.id)).toEqual([
      "provider-refresh-all",
      "provider-add",
    ]);
    expect(refreshAll?.getAttribute("aria-describedby")).toBeNull();
    expect(positionOf(root, "options-help-provider-refresh-all")).toBe(-1);

    for (const id of [
      "options-detect-open-portals",
      "options-provider-cache-max-age",
    ]) {
      expect(positionOf(root, id)).toBe(-1);
      expect(
        positionOf(section.settingsElement as unknown as FakeElement, id),
      ).toBeGreaterThan(-1);
    }
  });
});
