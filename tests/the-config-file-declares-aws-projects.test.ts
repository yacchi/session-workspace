import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { parseIni } from "../src/domain/ini";
import { projectProviderFromIni } from "../src/domain/project-provider-from-ini";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import { readSettingsIni } from "../src/domain/settings-ini";
import { writeAwsProjectsBack } from "../src/domain/settings-ini-write-back";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const PROFILE = "[profile example]\nregion = us-east-1\n";
const DECLARED = `${PROFILE}\n[sws-settings]\ntheme = dark\naws_projects = true\n`;

const loopback: ProviderEntry = {
  id: "loopback-a1b2c3d4",
  name: "local",
  kind: "loopback",
  enabled: true,
  endpoint: "http://127.0.0.1:8123/config",
};
const corp: ProviderEntry = {
  id: "s3-zz99yy88",
  name: "corp",
  kind: "s3",
  enabled: true,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://ssoins-example000000000.portal.ap-northeast-1.app.aws",
    oidcRegion: "ap-northeast-1",
  },
  fetchIdentity: null,
  derivedFrom: "corp",
};

const settingsOf = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

const parsed = (text: string) =>
  parseIni(text, "tolerant", { allowNoProfiles: true });

describe("the project Provider follows aws_projects", () => {
  it("gets the same id on every device, whatever else each device holds", () => {
    const first = projectProviderFromIni(
      settingsOf([loopback]),
      parsed(DECLARED),
    );
    const second = projectProviderFromIni(settingsOf([corp]), parsed(DECLARED));

    const projectOf = (settings: ProviderIntegrationSettings | null) =>
      settings?.providers.find((entry) => entry.kind === "project");
    expect(projectOf(first)).toBeDefined();
    expect(projectOf(first)).toStrictEqual(projectOf(second));
  });

  it("drops the project Provider when the config file no longer declares it", () => {
    const held = projectProviderFromIni(settingsOf([corp]), parsed(DECLARED));

    expect(
      projectProviderFromIni(held!, parsed(PROFILE))?.providers,
    ).toStrictEqual([corp]);
  });

  it("leaves the Providers alone without a config file", () => {
    const held = projectProviderFromIni(settingsOf([]), parsed(DECLARED))!;

    expect(projectProviderFromIni(held, null)).toBeNull();
  });
});

describe("writeAwsProjectsBack", () => {
  it("writes true and then removes the line", () => {
    const on = writeAwsProjectsBack(
      `${PROFILE}\n[sws-settings]\ntheme = dark\n`,
      true,
    );
    expect(on).toStrictEqual({
      ok: true,
      text: DECLARED,
      sections: ["sws-settings"],
    });

    const off = writeAwsProjectsBack(DECLARED, false);
    expect(off.ok && off.text).toBe(
      `${PROFILE}\n[sws-settings]\ntheme = dark\n`,
    );
    expect(
      readSettingsIni(parsed(off.ok ? (off.text ?? "") : "")).awsProjects,
    ).toBeUndefined();
  });
});

const findById = (element: FakeElement, id: string): FakeElement | null => {
  if (element.id === id) return element;
  for (const child of element.children) {
    const hit = findById(child, id);
    if (hit) return hit;
  }
  return null;
};

const byId = (element: FakeElement, id: string): FakeElement => {
  const found = findById(element, id);
  if (!found) throw new Error(`missing element #${id}`);
  return found;
};

const findByClass = (element: FakeElement, name: string): FakeElement[] =>
  element.children.flatMap((child) => [
    ...(child.className.split(/\s+/).includes(name) ? [child] : []),
    ...findByClass(child, name),
  ]);

const settled = async (): Promise<void> => {
  for (let tick = 0; tick < 4; tick += 1)
    await new Promise((resolve) => setTimeout(resolve, 0));
};

const harness = (providers: ProviderEntry[], text: string) => {
  const writes: string[] = [];
  const saved: ProviderEntry[][] = [];
  const list = createProviderListSection({
    locale: "en",
    onSave: async (next) => {
      saved.push(next);
      return settingsOf(next);
    },
    onManualWriteBack: async (written) => {
      writes.push(written);
      list.setManualConfiguration(parsed(written), written);
      return true;
    },
  });
  list.setManualConfiguration(parsed(text), text);
  list.setSettings(settingsOf(providers));
  return { element: list.element as unknown as FakeElement, writes, saved };
};

describe("the Providers screen writes aws_projects back", () => {
  beforeEach(() => {
    installFakeDocument();
    (globalThis as { chrome?: unknown }).chrome = {
      permissions: { request: async () => true },
    };
  });
  afterEach(() => {
    removeFakeDocument();
    delete (globalThis as { chrome?: unknown }).chrome;
  });

  it("when the project Provider is added", async () => {
    const ui = harness([], PROFILE);

    byId(ui.element, "provider-add").dispatch("click");
    const kind = byId(ui.element, "provider-editor-kind");
    kind.value = "project";
    kind.dispatch("change");
    byId(ui.element, "provider-editor-save").dispatch("click");
    await settled();

    expect(ui.writes).toStrictEqual([
      `${PROFILE}\n[sws-settings]\naws_projects = true\n`,
    ]);
  });

  it("when the project Provider is removed", async () => {
    const ui = harness(
      [
        {
          id: "projects",
          name: "AWS projects",
          kind: "project",
          enabled: true,
        },
      ],
      DECLARED,
    );

    const row = findByClass(ui.element, "provider-card").find(
      (card) => card.dataset.providerId === "projects",
    )!;
    findByClass(row, "provider-row-details")[0].dispatch("click");
    byId(ui.element, "provider-details-remove").dispatch("click");
    byId(ui.element, "provider-remove-confirm").dispatch("click");
    await settled();

    expect(ui.saved.at(-1)).toStrictEqual([]);
    expect(ui.writes).toStrictEqual([
      `${PROFILE}\n[sws-settings]\ntheme = dark\n`,
    ]);
  });
});
