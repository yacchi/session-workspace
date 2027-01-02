import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { organizationCopy } from "../src/application/organization-copy";
import { createSitePreviewView } from "../src/application/site-preview-view";
import {
  createSiteShareView,
  type SharePorts,
} from "../src/application/site-share-view";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import {
  organizationProviderEntry,
  parseOrganizationDocument,
  type OrganizationDocument,
  type OrganizationProvider,
} from "../src/domain/organization-document";
import { exportOrganizationSettings } from "../src/domain/organization-export";
import {
  previewOrganizationDocument,
  type OrganizationPreviewInput,
} from "../src/domain/organization-preview";
import {
  withSessionTags,
  type ProviderEntry,
} from "../src/domain/provider-integration";
import {
  DEFAULT_UI_SETTINGS,
  type UiSettings,
} from "../src/domain/ui-settings";
import {
  type FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const START_URL = "https://ssoins-example000000000.portal.us-east-1.app.aws";
const team: Extract<ProviderEntry, { kind: "s3" }> = {
  id: "s3-team",
  name: "team",
  kind: "s3",
  enabled: true,
  sources: ["identity-center", "s3"],
  region: "us-east-1",
  bucket: "example-config",
  key: "roles.ini",
  awsDeployment: {
    kind: "identity-center",
    startUrl: START_URL,
    oidcRegion: "us-east-1",
  },
  fetchIdentity: {
    accountId: "111122223333",
    rolePatterns: ["ConfigReader"],
  },
  derivedFrom: "private-session",
  sessionTags: ["private-tag"],
};
const fromOrganization: ProviderEntry = {
  ...withSessionTags(team, null),
  id: "s3-org-roles",
  name: "roles",
  derivedFrom: null,
};
const local: ProviderEntry = {
  id: "loopback-1",
  name: "local",
  kind: "loopback",
  enabled: true,
  endpoint: "http://127.0.0.1:9911/config",
};
const ui: UiSettings = {
  ...DEFAULT_UI_SETTINGS,
  theme: "dark",
  tagRules: [{ tag: "prod", listed: "always", color: "#aa0000", priority: 3 }],
};
const settingsWith = (providers: ProviderEntry[]) => ({
  schemaVersion: 2 as const,
  providers,
});

const nodes = (root: FakeElement): FakeElement[] => [
  root,
  ...root.children.flatMap(nodes),
];
const byId = (root: FakeElement, id: string): FakeElement | undefined =>
  nodes(root).find((node) => node.id === id);
const textOf = (root: FakeElement): string =>
  nodes(root)
    .map((node) => node.textContent ?? "")
    .join("\n");

const text = organizationCopy("en").site;

beforeEach(() => {
  installFakeDocument();
});
afterEach(() => {
  removeFakeDocument();
});

describe("what is handed over", () => {
  it("leaves out settings the person never changed", () => {
    expect(
      exportOrganizationSettings(
        {
          ...DEFAULT_UI_SETTINGS,
          preferTagColor: !DEFAULT_UI_SETTINGS.preferTagColor,
        },
        settingsWith([]),
      ).content.settings,
    ).toEqual({
      preferTagColor: {
        strength: "recommended",
        value: !DEFAULT_UI_SETTINGS.preferTagColor,
      },
    });
  });

  it("hands over only the Console enhancements that were changed", () => {
    const { settings } = exportOrganizationSettings(
      {
        ...DEFAULT_UI_SETTINGS,
        consoleEnhancements: {
          ...DEFAULT_UI_SETTINGS.consoleEnhancements,
          tabGrouping: false,
        },
      },
      settingsWith([]),
    ).content;
    expect(settings).toEqual({
      consoleEnhancements: {
        tabGrouping: { strength: "recommended", value: false },
      },
    });
  });

  it("expresses a Provider as it is, without its derived fields", () => {
    const exported = exportOrganizationSettings(
      ui,
      settingsWith([
        team,
        fromOrganization,
        local,
        { ...team, id: "s3-off", enabled: false },
      ]),
    );
    const { providers } = exported.content;
    expect(providers.map(({ id }) => id)).toEqual(["s3-team", "roles"]);
    expect(exported.leftOutProviders).toBe(2);
    expect(JSON.stringify(exported)).not.toContain("private-");
    expect(organizationProviderEntry(providers[1]!)).toEqual(fromOrganization);
  });

  it("gives a Provider whose id does not fit, or is taken, another one", () => {
    const { providers } = exportOrganizationSettings(
      ui,
      settingsWith([
        fromOrganization,
        { ...team, id: "roles" },
        { ...team, id: `s3-${"x".repeat(60)}` },
      ]),
    ).content;
    expect(providers.map(({ id }) => id)).toEqual([
      "roles",
      "provider-2",
      "provider-3",
    ]);
  });
});

describe("the consent screen", () => {
  const mount = async (overrides: Partial<SharePorts> = {}) => {
    const source = { ui, providers: settingsWith([team, local]) };
    const ports = {
      isPending: vi.fn(async () => true),
      readSettings: vi.fn(async () => source),
      approve: vi.fn<SharePorts["approve"]>(async () => true),
      decline: vi.fn(async () => true),
      close: vi.fn(),
      ...overrides,
    };
    const view = createSiteShareView({ locale: "en", ports });
    await view.start();
    const root = view.element as unknown as FakeElement;
    return {
      view,
      root,
      ports,
      source,
      press: (id: string) =>
        byId(root, `organization-setup-share-${id}`)!.dispatch("click"),
      untick: (part: string) => {
        const box = byId(root, `site-share-${part}`)!;
        box.checked = false;
        box.dispatch("change");
      },
      content: () => byId(root, "site-share-content")?.textContent,
    };
  };

  it("hands over exactly what it shows, even when the settings change meanwhile", async () => {
    const { press, content, ports, source, root } = await mount();
    const shown = content()!;
    expect(textOf(root)).toContain(text.shareLeftOut(1));
    source.ui = { ...ui, theme: "light" };
    (source.providers.providers[0] as { name: string }).name = "renamed";
    press("approve");
    press("approve");
    expect(ports.approve).toHaveBeenCalledExactlyOnceWith(shown);
    const parsed = parseOrganizationDocument(shown);
    expect(parsed.ok && Object.keys(parsed.document).sort()).toEqual([
      "providers",
      "settings",
      "tagRules",
      "version",
    ]);
    expect(parsed.ok && parsed.document.settings?.theme).toEqual({
      strength: "recommended",
      value: "dark",
    });
    await vi.waitFor(() =>
      expect(byId(root, "site-share-message")?.textContent).toBe(
        text.shareApproved,
      ),
    );
    expect(byId(root, "organization-setup-share-approve")).toBeUndefined();
  });

  it.each(["settings", "tagRules", "providers"])(
    "leaves %s out once unticked",
    async (part) => {
      const { press, untick, ports } = await mount();
      untick(part);
      press("approve");
      const document = JSON.parse(vi.mocked(ports.approve).mock.calls[0]![0]);
      expect(document).not.toHaveProperty(part);
      expect(Object.keys(document)).toHaveLength(3);
    },
  );

  it("sends nothing but the refusal on Cancel", async () => {
    const { press, ports, root } = await mount();
    press("cancel");
    press("approve");
    await vi.waitFor(() =>
      expect(byId(root, "site-share-message")?.textContent).toBe(
        text.shareDeclined,
      ),
    );
    expect(ports.decline).toHaveBeenCalledTimes(1);
    expect(ports.approve).not.toHaveBeenCalled();
  });

  it("offers nothing to hand over for a request that is gone", async () => {
    const { root, ports } = await mount({ isPending: async () => false });
    expect(textOf(root)).toContain(text.gone);
    expect(byId(root, "organization-setup-share-approve")).toBeUndefined();
    expect(ports.readSettings).not.toHaveBeenCalled();
  });

  it("does nothing after a newer flow replaced it", async () => {
    const { view, press, ports } = await mount();
    view.stop();
    press("approve");
    press("cancel");
    expect(ports.approve).not.toHaveBeenCalled();
    expect(ports.decline).not.toHaveBeenCalled();
  });
});

const role = (name: string, rest: string): string =>
  `[profile ${name}]\naws_account_id = 111122223333\nrole_name = ${name}\n${rest}\n`;
const graph = resolveConfiguration(
  parseIni(
    role("alpha", "sws_tags = prod") +
      role("beta", "sws_tags = sandbox") +
      role("gamma", "sws_tags = prod\ncolor = #00aa00") +
      role("delta", "sws_tags = other"),
    "tolerant",
  ),
);
const draftProvider: OrganizationProvider = {
  id: "new",
  strength: "recommended",
  kind: "s3",
  name: "new roles",
  sources: ["s3"],
  region: "us-east-1",
  bucket: "example-other",
  key: "roles.ini",
  awsDeployment: team.awsDeployment,
  fetchIdentity: team.fetchIdentity,
};
const draft: OrganizationDocument = {
  version: 1,
  tagRules: [
    { tag: "prod", listed: "always", color: "#0000aa", strength: "fixed" },
    { tag: "sandbox", listed: "search", strength: "recommended" },
  ],
  providers: [draftProvider],
};
const state = (): OrganizationPreviewInput => ({
  ui: {
    ...ui,
    tagRules: [{ tag: "prod", listed: "always", color: "#aa0000" }],
  },
  providers: settingsWith([team]),
  graph,
  contributions: [
    { sourceId: team.id, kind: "provider", profileNames: ["alpha"] },
  ],
});

describe("the preview", () => {
  it("compares the person's roles with and without the draft", () => {
    const before = state();
    const kept = structuredClone(before);
    const preview = previewOrganizationDocument(before, draft);
    expect(preview).toMatchObject({
      unchanged: 2,
      unknownProviders: ["new roles"],
      renamedProviders: [],
    });
    expect(preview.changed).toEqual([
      {
        profileName: "alpha",
        displayName: null,
        color: { before: "#aa0000", after: "#0000aa" },
        listed: null,
        priority: null,
        attachedTags: null,
      },
      {
        profileName: "beta",
        displayName: null,
        color: null,
        listed: { before: "always", after: "search" },
        priority: null,
        attachedTags: null,
      },
    ]);
    expect(before).toEqual(kept);
  });

  it("brings back a role's own color when the draft stops preferring tag colors", () => {
    const input = state();
    input.ui = { ...input.ui, preferTagColor: true };
    const preview = previewOrganizationDocument(input, {
      version: 1,
      settings: { preferTagColor: { strength: "fixed", value: false } },
      tagRules: [
        {
          tag: "prod",
          listed: "always",
          color: "#aa0000",
          strength: "fixed",
        },
      ],
    });
    expect(preview.changed).toMatchObject([
      {
        profileName: "gamma",
        color: { before: "#aa0000", after: "#00aa00" },
      },
    ]);
  });

  it("shows a recommended color although the person has an own rule for the tag", () => {
    const preview = previewOrganizationDocument(state(), {
      version: 1,
      tagRules: [
        {
          tag: "prod",
          listed: "always",
          color: "#0000aa",
          strength: "recommended",
        },
      ],
    });
    expect(preview.changed).toMatchObject([
      { profileName: "alpha", color: { before: "#aa0000", after: "#0000aa" } },
    ]);
  });

  it("knows a Provider already read, and says when its name changes", () => {
    const input = state();
    const entry = organizationProviderEntry(draftProvider);
    input.providers = settingsWith([{ ...entry, name: "old name" }]);
    input.contributions = [
      { sourceId: entry.id, kind: "provider", profileNames: ["alpha"] },
    ];
    expect(previewOrganizationDocument(input, draft)).toMatchObject({
      unknownProviders: [],
      renamedProviders: ["new roles"],
    });
  });

  it("shows the draft as text, with no way to apply it, and says its script is not run", async () => {
    const markup = "<img src=x onerror=alert(1)>";
    const view = createSitePreviewView({
      locale: "en",
      ports: {
        takeDraft: async () =>
          JSON.stringify({
            ...draft,
            providers: [{ ...draftProvider, name: markup }],
            script: { source: "throw new Error('run')" },
          }),
        readState: async () => state(),
        close: () => undefined,
      },
    });
    await view.start();
    const root = view.element as unknown as FakeElement;
    expect(textOf(root)).toContain(text.previewUnknown(markup));
    expect(textOf(root)).toContain(text.previewNoScript);
    expect(
      nodes(root)
        .filter((node) => node.tagName === "button")
        .map((node) => node.id),
    ).toEqual(["organization-setup-close"]);
    expect(nodes(root).filter((node) => node.tagName === "a")).toHaveLength(1);
  });
});
