import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import { installFakeDocument, removeFakeDocument } from "./fake-dom";
import type { FakeElement } from "./fake-dom";

// A DISABLED CONNECTION HAS NOTHING TO CONNECT.
//
// Only an enabled entry has a runtime behind it, so Connect on a disabled one
// reached a coordinator that had never heard of it and came back
// "ACTION_REJECTED" — a code that answers nothing for the person who pressed
// the button. It is also the FIRST button they meet: every connection is added
// switched off on purpose, so this was the ordinary first interaction.

const entryOf = (enabled: boolean): ProviderEntry => ({
  id: "s3-abcd",
  name: "corp",
  kind: "s3",
  enabled,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "ap-northeast-1",
  },
  fetchIdentity: null,
  derivedFrom: "corp",
});

const settingsOf = (enabled: boolean): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [entryOf(enabled)],
});

const findByClass = (
  element: FakeElement,
  className: string,
): FakeElement[] => {
  const found: FakeElement[] = [];
  const walk = (node: FakeElement): void => {
    if (node.className?.split(" ").includes(className)) found.push(node);
    for (const child of node.children) walk(child as FakeElement);
  };
  walk(element);
  return found;
};

const openOn = (
  enabled: boolean,
  onConnect: (providerId: string) => void = () => undefined,
): FakeElement => {
  const list = createProviderListSection({
    locale: "en",
    onSave: async () => null,
    onConnect,
  });
  list.setSettings(settingsOf(enabled));
  return list.element as unknown as FakeElement;
};

describe("the action a row offers", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("is Connect when the connection is on", () => {
    const element = openOn(true);
    expect(findByClass(element, "provider-row-connect")).toHaveLength(1);
    expect(findByClass(element, "provider-row-enable")).toHaveLength(0);
  });

  it("is switching it on when it is off, because that is the step before connecting", () => {
    const element = openOn(false);
    const enable = findByClass(element, "provider-row-enable");

    expect(findByClass(element, "provider-row-connect")).toHaveLength(0);
    expect(enable).toHaveLength(1);
    expect(enable[0].textContent).toBe(providerCopy("en").rowEnable);
  });

  it("never asks the coordinator to connect something it has no runtime for", () => {
    // The defect, stated as the thing that must not happen: pressing the row's
    // one action on a disabled connection used to reach connect.
    const asked: string[] = [];
    const element = openOn(false, (providerId) => asked.push(providerId));

    findByClass(element, "provider-row-enable")[0].dispatch("click");
    expect(asked).toEqual([]);
  });
});
