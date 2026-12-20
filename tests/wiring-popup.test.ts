import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";
import { DEFAULT_UI_SETTINGS } from "../src/domain/ui-settings";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import { TAG_SELECTION_STORAGE_KEY } from "../src/infrastructure/tag-selection-repository";

// WHAT THE POPUP DOES BEFORE ANYBODY CLICKS ANYTHING.
//
// `popup.ts` is 352 lines and none of them were ever executed by a test. Every
// section it mounts is tested on its own; the file that decides WHICH sections
// exist, in what order, and what they are given, was not. A popup that throws
// while mounting shows the reader an empty panel and says nothing.
//
// It asks for one thing from the page — `main` — and everything else from the
// background. Both are given here, and the assertions are about what it put on
// the page and what it asked for.

const asked: string[] = [];
const storageListeners: Array<
  (
    changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
    areaName: string,
  ) => void
> = [];

const stub = (mainElement: FakeElement): void => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "test-extension",
        getURL: (path: string) => `chrome-extension://test/${path}`,
        // Every answer is a refusal, which is the harder case: the popup has to
        // mount and say so rather than mount nothing.
        // The callback form is the one the session view and the workspace use;
        // a stub that only resolves a promise leaves their first batch pending
        // forever, and with it every read after the first batch.
        sendMessage: (
          message: { type?: string },
          callback?: (response: unknown) => void,
        ) => {
          asked.push(String(message.type));
          if (typeof callback === "function") {
            callback(undefined);
            return undefined;
          }
          return Promise.resolve(undefined);
        },
        onMessage: { addListener: () => undefined },
      },
      storage: {
        local: {
          get: async (key?: unknown) =>
            key === "settings.ui"
              ? { "settings.ui": { ...DEFAULT_UI_SETTINGS } }
              : {},
          set: async () => undefined,
          remove: async () => undefined,
          onChanged: { addListener: () => undefined },
        },
        session: {
          get: async () => ({}),
          set: async () => undefined,
          remove: async () => undefined,
        },
        sync: { get: async () => ({}), set: async () => undefined },
        onChanged: {
          addListener: (listener: (typeof storageListeners)[number]): void => {
            storageListeners.push(listener);
          },
        },
      },
      tabs: { query: async () => [], create: async () => ({ id: 1 }) },
      windows: { getCurrent: async () => ({ id: 11, incognito: false }) },
      permissions: { contains: async () => true },
      i18n: { getUILanguage: () => "en" },
    },
  });
  const surface = document as unknown as {
    querySelector: () => FakeElement;
    body: FakeElement;
  };
  surface.querySelector = () => mainElement;
  // The popup hangs its same-account dialog off the body, which the fake
  // document does not have until a test says the page has one.
  surface.body = new FakeElement("body");
};

const untilAsked = async (type: string): Promise<void> => {
  for (let tick = 0; tick < 100 && !asked.includes(type); tick += 1) {
    await new Promise((done) => setTimeout(done, 0));
  }
};

afterEach(() => {
  removeFakeDocument();
  vi.resetModules();
  asked.length = 0;
  storageListeners.length = 0;
});

describe("what the popup mounts", () => {
  it("puts something on the page, even when the background answers nothing", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);

    await import("../src/popup");
    // The popup asks as it mounts; the answers arrive a microtask later.
    await new Promise((done) => setTimeout(done, 0));

    // Not "the right sections" — that is each section's own test. This is the
    // one thing no section test can say: the panel is not empty.
    expect(main.children.length).toBeGreaterThan(0);
  }, 30_000);

  it("asks the background for the workspace as it opens", async () => {
    installFakeDocument();
    stub(new FakeElement("main"));

    await import("../src/popup");
    await new Promise((done) => setTimeout(done, 0));

    expect(asked.length).toBeGreaterThan(0);
  }, 30_000);

  it("leaves it to the list to say there is no configuration", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);
    const chromeStub = globalThis.chrome as unknown as {
      runtime: {
        sendMessage: (
          m: { type?: string; requestId?: string },
          reply?: (response: unknown) => void,
        ) => Promise<unknown>;
      };
    };
    chromeStub.runtime.sendMessage = (message, reply) => {
      asked.push(String(message.type));
      const answer =
        message.type === "GET_ACTIVE_CONFIGURATION"
          ? {
              protocolVersion: 1,
              requestId: message.requestId,
              ok: true,
              active: null,
            }
          : undefined;
      reply?.(answer);
      return Promise.resolve(answer);
    };
    const nodes = (): FakeElement[] => {
      const all: FakeElement[] = [];
      const walk = (node: FakeElement): void => {
        all.push(node);
        node.children.forEach(walk);
      };
      walk(main);
      return all;
    };
    const status = (): FakeElement | undefined =>
      nodes().find((node) => node.id === "status");
    const list = (): FakeElement | undefined =>
      nodes().find((node) => node.tagName === "ul");

    await import("../src/popup");
    await untilAsked("GET_ACTIVE_CONFIGURATION");
    for (
      let tick = 0;
      tick < 100 && !(list()?.textContent ?? "").includes("No active");
      tick++
    )
      await new Promise((done) => setTimeout(done, 0));

    expect(list()?.textContent).toContain("No active configuration.");
    expect(status()?.textContent).toBe("");
  }, 30_000);

  // The popup reports mode and state; every operation on a provider is on the
  // options page. Checked on the mounted tree, so a control added by any route
  // — a helper, a shared panel — is caught, not only one this file imports.
  it("offers no provider operation, only the status line", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);

    await import("../src/popup");
    await new Promise((done) => setTimeout(done, 0));

    const all: FakeElement[] = [];
    const walk = (node: FakeElement): void => {
      all.push(node);
      node.children.forEach(walk);
    };
    walk(main);
    const ids = all.map((node) => node.id);
    for (const id of [
      "provider-connect",
      "provider-fetch",
      "provider-disconnect",
      "provider-retry",
      "provider-status-panel",
    ])
      expect(ids).not.toContain(id);
    expect(ids).toContain("popup-status-line");
    expect(ids).toContain("popup-open-options");
  }, 30_000);

  it("warms the issuing token once on every open", async () => {
    installFakeDocument();
    stub(new FakeElement("main"));

    await import("../src/popup");
    await new Promise((done) => setTimeout(done, 0));

    expect(asked.filter((type) => type === "WARM_ISSUING_TOKEN")).toHaveLength(
      1,
    );
  }, 30_000);

  it("renders while the warm-up never answers", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);
    const chromeStub = globalThis.chrome as unknown as {
      runtime: { sendMessage: (m: { type?: string }) => Promise<unknown> };
    };
    const original = chromeStub.runtime.sendMessage;
    chromeStub.runtime.sendMessage = (message) =>
      message.type === "WARM_ISSUING_TOKEN"
        ? new Promise(() => undefined)
        : original(message);

    await import("../src/popup");
    await new Promise((done) => setTimeout(done, 0));

    expect(main.children.length).toBeGreaterThan(0);
  }, 30_000);

  // THE SESSION DETAILS ARE NOT HERE ANY MORE: they are a window the settings
  // page opens. Checked on the mounted tree, so a fold brought back by any
  // route — a helper, a shared block — is caught.
  it("mounts no session details fold and no way to get a session again", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);

    await import("../src/popup");
    await new Promise((done) => setTimeout(done, 0));

    const all: FakeElement[] = [];
    const walk = (node: FakeElement): void => {
      all.push(node);
      node.children.forEach(walk);
    };
    walk(main);
    expect(all.map((node) => node.tagName)).not.toContain("details");
    expect(all.map((node) => node.tagName)).not.toContain("summary");
    for (const retired of ["session-workspace", "session-lifecycle"])
      expect(all.map((node) => node.className)).not.toContain(retired);
    const text = all.map((node) => node.textContent ?? "").join(" ");
    expect(text).not.toContain("Session details");
    expect(text).not.toContain("again from");
    // It still asks for the sessions itself: the list says which are running.
    expect(asked).toContain("GET_SESSION_VIEW");
  }, 30_000);

  // PRESSING A ROW DRAWS NOTHING BESIDE THE LIST. A pane of the pressed
  // profile's details flashed on every press and, while searching, showed
  // little but debug lines.
  it("draws no details of the row it pressed", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);
    const chromeStub = globalThis.chrome as unknown as {
      runtime: {
        sendMessage: (
          m: { type?: string; requestId?: string },
          reply?: (response: unknown) => void,
        ) => Promise<unknown>;
      };
    };
    chromeStub.runtime.sendMessage = (message, reply) => {
      asked.push(String(message.type));
      const rawIni =
        "[working]\naws_account_id = 222222222222\nrole_name = Role\n";
      const graph = resolveConfiguration(parseIni(rawIni));
      const answer =
        message.type === "GET_ACTIVE_CONFIGURATION"
          ? {
              protocolVersion: 1,
              requestId: message.requestId,
              ok: true,
              active: {
                schemaVersion: 1,
                rawIni,
                revision: 1,
                graph,
                diagnostics: graph.diagnostics,
              },
            }
          : undefined;
      reply?.(answer);
      return Promise.resolve(answer);
    };
    const nodes = (): FakeElement[] => {
      const all: FakeElement[] = [];
      const walk = (node: FakeElement): void => {
        all.push(node);
        node.children.forEach(walk);
      };
      walk(main);
      return all;
    };
    const row = (): FakeElement | undefined =>
      nodes().find((node) => node.dataset.profileName === "working");

    await import("../src/popup");
    for (let tick = 0; tick < 50 && !row(); tick++)
      await new Promise((done) => setTimeout(done, 0));
    row()!.dispatch("click");
    await new Promise((done) => setTimeout(done, 0));

    expect(asked).toContain("START_DIRECT_SWITCH");
    const text = nodes()
      .map((node) => node.textContent ?? "")
      .join(" ");
    // The account and role are searchable, never printed: only a detail pane
    // ever wrote them out.
    expect(text).not.toContain("222222222222");
    expect(nodes().map((node) => node.tagName)).not.toContain("h3");
  }, 30_000);

  // THE ROW'S SIGN-OUT, end to end inside the popup: the icon spends the token
  // the session view handed over for that slot, and nothing is switched.
  it("signs a row's session out from its icon, and switches nothing", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);
    const slot = "console.aws.amazon.com|222222222222-one";
    const sent: Array<{ type?: string; payload?: unknown }> = [];
    const chromeStub = globalThis.chrome as unknown as {
      runtime: {
        sendMessage: (
          m: {
            type?: string;
            requestId?: string;
            payload?: unknown;
          },
          reply?: (response: unknown) => void,
        ) => Promise<unknown>;
      };
    };
    const answerFor = (message: {
      type?: string;
      requestId?: string;
    }): unknown => {
      // A list to draw the row in: the rows are drawn under a configuration.
      if (message.type === "GET_ACTIVE_CONFIGURATION") {
        const rawIni =
          "[working]\naws_account_id = 222222222222\nrole_name = Role\n";
        const graph = resolveConfiguration(parseIni(rawIni));
        return {
          protocolVersion: 1,
          requestId: message.requestId,
          ok: true,
          active: {
            schemaVersion: 1,
            rawIni,
            revision: 1,
            graph,
            diagnostics: graph.diagnostics,
          },
        };
      }
      if (message.type !== "GET_SESSION_VIEW") return undefined;
      return {
        protocolVersion: 2,
        requestId: message.requestId,
        ok: true,
        sections: [
          { kind: "locale", locale: "en" },
          {
            kind: "sessions",
            rows: [
              {
                rowId: slot,
                instance: { identitySlotKey: slot, activationEpoch: 1 },
                parent: null,
                depth: 0,
                route: "reissue",
                status: "active",
                attribution: "unconfirmed",
                profileName: null,
                entryProfileName: null,
                resolution: "none",
                accountId: "222222222222",
                principalLabel: "Role",
                expiresAt: null,
                commands: [{ kind: "START_SIGN_OUT", actionId: "token-1" }],
              },
            ],
          },
          { kind: "recoveries", rows: [] },
          { kind: "actions", rows: [] },
        ],
      };
    };
    // Answered through the callback, which is how the popup's requests read
    // their reply.
    chromeStub.runtime.sendMessage = (message, reply) => {
      sent.push({ type: message.type, payload: message.payload });
      const answer = answerFor(message);
      reply?.(answer);
      return Promise.resolve(answer);
    };

    await import("../src/popup");
    // The configuration is asked for after the first paint; the row is drawn
    // once both answers are in.
    const iconOf = (): FakeElement | undefined => {
      const all: FakeElement[] = [];
      const walk = (node: FakeElement): void => {
        all.push(node);
        node.children.forEach(walk);
      };
      walk(main);
      return all.find((node) => node.className === "session-sign-out");
    };
    for (let tick = 0; tick < 50 && !iconOf(); tick++)
      await new Promise((done) => setTimeout(done, 0));
    const icon = iconOf();
    expect(icon).toBeDefined();
    sent.length = 0;

    icon!.dispatch("click", { stopPropagation: () => undefined });
    await new Promise((done) => setTimeout(done, 0));

    expect(sent.map((message) => message.type)).toContain(
      "RUN_SESSION_VIEW_COMMAND",
    );
    expect(
      sent.find((message) => message.type === "RUN_SESSION_VIEW_COMMAND")
        ?.payload,
    ).toEqual({
      actionId: "token-1",
      kind: "START_SIGN_OUT",
      target: { identitySlotKey: slot, activationEpoch: 1 },
      source: null,
    });
    expect(sent.map((message) => message.type)).not.toContain(
      "START_DIRECT_SWITCH",
    );
  }, 30_000);
});

describe("tag colours while the popup is open", () => {
  const workingIni =
    "[working]\naws_account_id = 222222222222\nrole_name = Role\nsws_tags = prod\n";
  const colouredRule = {
    tag: "prod",
    listed: "always",
    color: "#cc3300",
  } as const;

  const ownColourIni =
    "[working]\naws_account_id = 222222222222\nrole_name = Role\ncolor = 3366ff\nsws_tags = prod\n";

  const configurationAnswer = (
    requestId: string | undefined,
    rawIni: string,
  ): unknown => {
    const graph = resolveConfiguration(parseIni(rawIni));
    return {
      protocolVersion: 1,
      requestId,
      ok: true,
      active: {
        schemaVersion: 1,
        rawIni,
        revision: 1,
        graph,
        diagnostics: graph.diagnostics,
      },
    };
  };

  const answerWithConfiguration = (
    held: { release?: () => void } | null = null,
    rawIni: string = workingIni,
  ): void => {
    const chromeStub = globalThis.chrome as unknown as {
      runtime: {
        sendMessage: (
          m: { type?: string; requestId?: string },
          reply?: (response: unknown) => void,
        ) => Promise<unknown>;
      };
    };
    chromeStub.runtime.sendMessage = (message, reply) => {
      asked.push(String(message.type));
      const answer =
        message.type === "GET_ACTIVE_CONFIGURATION"
          ? configurationAnswer(message.requestId, rawIni)
          : undefined;
      if (held !== null && message.type === "GET_ACTIVE_CONFIGURATION") {
        const earlier = held.release;
        held.release = () => {
          earlier?.();
          reply?.(answer);
        };
        return Promise.resolve(undefined);
      }
      reply?.(answer);
      return Promise.resolve(answer);
    };
  };

  const nodesOf = (main: FakeElement): FakeElement[] => {
    const all: FakeElement[] = [];
    const walk = (node: FakeElement): void => {
      all.push(node);
      node.children.forEach(walk);
    };
    walk(main);
    return all;
  };

  const rowOf = (main: FakeElement): FakeElement | undefined =>
    nodesOf(main).find((node) => node.dataset.profileName === "working");

  const untilTrue = async (check: () => boolean): Promise<void> => {
    const deadline = Date.now() + 10_000;
    while (!check() && Date.now() < deadline)
      await new Promise((done) => setTimeout(done, 0));
  };

  const deliverSettingsChange = (change: {
    oldValue: unknown;
    newValue: unknown;
  }): void => {
    for (const listener of storageListeners)
      listener({ "settings.ui": change }, "local");
  };

  it("colours a tagged row when a coloured rule arrives while the popup is open", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);
    answerWithConfiguration();

    await import("../src/popup");
    await untilTrue(() => rowOf(main) !== undefined);
    expect(
      rowOf(main)!.attributes.get("data-arw-profile-color"),
    ).toBeUndefined();
    const configurationReads = (): number =>
      asked.filter((type) => type === "GET_ACTIVE_CONFIGURATION").length;
    const readsBefore = configurationReads();

    deliverSettingsChange({
      oldValue: { ...DEFAULT_UI_SETTINGS },
      newValue: { ...DEFAULT_UI_SETTINGS, tagRules: [colouredRule] },
    });
    await untilTrue(
      () => rowOf(main)?.attributes.get("data-arw-profile-color") === "#cc3300",
    );

    expect(rowOf(main)!.attributes.get("data-arw-profile-color")).toBe(
      "#cc3300",
    );
    expect(configurationReads()).toBe(readsBefore);
  }, 30_000);

  it("keeps the new colour when the configuration answers after the rule changed", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);
    const held: { release?: () => void } = {};
    answerWithConfiguration(held);

    await import("../src/popup");
    await untilTrue(
      () => asked.includes("GET_ACTIVE_CONFIGURATION") && !main.hidden,
    );

    deliverSettingsChange({
      oldValue: { ...DEFAULT_UI_SETTINGS },
      newValue: { ...DEFAULT_UI_SETTINGS, tagRules: [colouredRule] },
    });
    held.release?.();
    await untilTrue(
      () => rowOf(main)?.attributes.get("data-arw-profile-color") === "#cc3300",
    );

    expect(rowOf(main)!.attributes.get("data-arw-profile-color")).toBe(
      "#cc3300",
    );
  }, 30_000);

  it("redraws nothing when a settings write leaves the tag rules equal", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);
    answerWithConfiguration();

    await import("../src/popup");
    await untilTrue(() => rowOf(main) !== undefined);
    const kept = rowOf(main);
    expect(kept).toBeDefined();

    deliverSettingsChange({
      oldValue: { ...DEFAULT_UI_SETTINGS },
      newValue: { ...DEFAULT_UI_SETTINGS, theme: "dark" },
    });
    for (let tick = 0; tick < 10; tick += 1)
      await new Promise((done) => setTimeout(done, 0));

    expect(rowOf(main)).toBe(kept);
  }, 30_000);

  it("takes the tag colour preference from the stored settings", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);
    const chromeStub = globalThis.chrome as unknown as {
      storage: { local: { get: (key?: unknown) => Promise<unknown> } };
    };
    const storedSettings = {
      ...DEFAULT_UI_SETTINGS,
      tagRules: [colouredRule],
      preferTagColor: true,
    };
    chromeStub.storage.local.get = async (key?: unknown) =>
      key === "settings.ui" ? { "settings.ui": storedSettings } : {};
    answerWithConfiguration(null, ownColourIni);

    await import("../src/popup");
    await untilTrue(
      () => rowOf(main)?.attributes.get("data-arw-profile-color") === "#cc3300",
    );

    expect(rowOf(main)!.attributes.get("data-arw-profile-color")).toBe(
      "#cc3300",
    );
  }, 30_000);

  it("re-colours the row when only the tag colour preference flips", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);
    const chromeStub = globalThis.chrome as unknown as {
      storage: { local: { get: (key?: unknown) => Promise<unknown> } };
    };
    const storedSettings = { ...DEFAULT_UI_SETTINGS, tagRules: [colouredRule] };
    chromeStub.storage.local.get = async (key?: unknown) =>
      key === "settings.ui" ? { "settings.ui": storedSettings } : {};
    answerWithConfiguration(null, ownColourIni);

    await import("../src/popup");
    await untilTrue(() => {
      const colour = rowOf(main)?.attributes.get("data-arw-profile-color");
      return colour !== undefined && colour !== "#cc3300";
    });
    expect(rowOf(main)!.attributes.get("data-arw-profile-color")).toBeDefined();
    expect(rowOf(main)!.attributes.get("data-arw-profile-color")).not.toBe(
      "#cc3300",
    );
    const configurationReads = (): number =>
      asked.filter((type) => type === "GET_ACTIVE_CONFIGURATION").length;
    const readsBefore = configurationReads();

    deliverSettingsChange({
      oldValue: storedSettings,
      newValue: { ...storedSettings, preferTagColor: true },
    });
    await untilTrue(
      () => rowOf(main)?.attributes.get("data-arw-profile-color") === "#cc3300",
    );

    expect(rowOf(main)!.attributes.get("data-arw-profile-color")).toBe(
      "#cc3300",
    );
    expect(configurationReads()).toBe(readsBefore);
    expect(nodesOf(main).some((node) => node.dataset.tag === "prod")).toBe(
      true,
    );
  }, 30_000);

  describe("remembering the chosen tags", () => {
    const prodRule = { tag: "prod", listed: "always" } as const;
    const devRule = { tag: "dev", listed: "always" } as const;
    const twoTagIni =
      "[working]\naws_account_id = 222222222222\nrole_name = Role\nsws_tags = prod\n\n[other]\naws_account_id = 111111111111\nrole_name = Role\nsws_tags = dev\n";
    const twoRuleSettings = {
      ...DEFAULT_UI_SETTINGS,
      tagRules: [prodRule, devRule],
    };

    let recorded: Array<Record<string, unknown>> = [];

    const storageAnswers = (settings: unknown, selection?: unknown): void => {
      recorded = [];
      const chromeStub = globalThis.chrome as unknown as {
        storage: {
          local: {
            get: (key?: unknown) => Promise<Record<string, unknown>>;
            set: (items: Record<string, unknown>) => Promise<void>;
          };
        };
      };
      chromeStub.storage.local.get = async (key?: unknown) => {
        const keys = Array.isArray(key) ? key : [key];
        const answer: Record<string, unknown> = {};
        if (keys.includes("settings.ui")) answer["settings.ui"] = settings;
        if (keys.includes(TAG_SELECTION_STORAGE_KEY) && selection !== undefined)
          answer[TAG_SELECTION_STORAGE_KEY] = selection;
        return answer;
      };
      chromeStub.storage.local.set = async (items) => {
        recorded.push({ ...items });
      };
    };

    const selectionWrites = (): unknown[] =>
      recorded
        .filter((items) =>
          Object.prototype.hasOwnProperty.call(
            items,
            TAG_SELECTION_STORAGE_KEY,
          ),
        )
        .map((items) => items[TAG_SELECTION_STORAGE_KEY]);

    const rowNamed = (
      main: FakeElement,
      name: string,
    ): FakeElement | undefined =>
      nodesOf(main).find((node) => node.dataset.profileName === name);

    const chipOf = (main: FakeElement, tag: string): FakeElement | undefined =>
      nodesOf(main).find(
        (node) => node.className === "popup-tag" && node.dataset.tag === tag,
      );

    const settled = async (): Promise<void> => {
      for (let tick = 0; tick < 10; tick += 1)
        await new Promise((done) => setTimeout(done, 0));
    };

    it("narrows the list to the stored tags and writes nothing when nothing changed", async () => {
      installFakeDocument();
      const main = new FakeElement("main");
      stub(main);
      answerWithConfiguration(null, twoTagIni);
      storageAnswers(twoRuleSettings, ["prod"]);

      await import("../src/popup");
      await untilTrue(() => rowNamed(main, "working") !== undefined);
      await settled();

      expect(rowNamed(main, "other")).toBeUndefined();
      expect(chipOf(main, "prod")!.attributes.get("aria-pressed")).toBe("true");
      expect(chipOf(main, "dev")!.attributes.get("aria-pressed")).toBe("false");
      expect(selectionWrites()).toEqual([]);
    }, 30_000);

    it("drops a stale stored tag and writes the pruned selection back", async () => {
      installFakeDocument();
      const main = new FakeElement("main");
      stub(main);
      answerWithConfiguration(null, twoTagIni);
      storageAnswers(twoRuleSettings, ["prod", "gone"]);

      await import("../src/popup");
      await untilTrue(() => rowNamed(main, "working") !== undefined);
      await settled();

      expect(rowNamed(main, "other")).toBeUndefined();
      expect(selectionWrites()).toEqual([["prod"]]);
    }, 30_000);

    it("keeps the stored selection when the settings read is malformed", async () => {
      installFakeDocument();
      const main = new FakeElement("main");
      stub(main);
      answerWithConfiguration(null, twoTagIni);
      storageAnswers("broken", ["prod"]);

      await import("../src/popup");
      await untilTrue(() => rowNamed(main, "other") !== undefined);
      await settled();

      expect(selectionWrites()).toEqual([]);
    }, 30_000);

    it("keeps the stored selection when a malformed settings change arrives while open", async () => {
      installFakeDocument();
      const main = new FakeElement("main");
      stub(main);
      answerWithConfiguration(null, twoTagIni);
      storageAnswers(twoRuleSettings, ["prod"]);

      await import("../src/popup");
      await untilTrue(
        () =>
          rowNamed(main, "working") !== undefined &&
          rowNamed(main, "other") === undefined,
      );

      deliverSettingsChange({
        oldValue: twoRuleSettings,
        newValue: "broken",
      });
      await untilTrue(() => rowNamed(main, "other") !== undefined);
      await settled();

      expect(selectionWrites()).toEqual([]);
    }, 30_000);

    it("writes the selection when a chip is pressed", async () => {
      installFakeDocument();
      const main = new FakeElement("main");
      stub(main);
      answerWithConfiguration(null, twoTagIni);
      storageAnswers(twoRuleSettings);

      await import("../src/popup");
      await untilTrue(
        () =>
          rowNamed(main, "working") !== undefined &&
          rowNamed(main, "other") !== undefined &&
          chipOf(main, "prod") !== undefined,
      );

      chipOf(main, "prod")!.dispatch("click");
      await untilTrue(() => rowNamed(main, "other") === undefined);

      expect(selectionWrites()).toEqual([["prod"]]);
      expect(chipOf(main, "prod")!.attributes.get("aria-pressed")).toBe("true");
    }, 30_000);

    it("clears the stored selection when the notice is pressed", async () => {
      installFakeDocument();
      const main = new FakeElement("main");
      stub(main);
      answerWithConfiguration(null, twoTagIni);
      storageAnswers(twoRuleSettings, ["prod", "dev"]);

      await import("../src/popup");
      await untilTrue(() =>
        nodesOf(main).some(
          (node) => node.className === "profile profile-notice",
        ),
      );

      nodesOf(main)
        .find((node) => node.className === "profile profile-notice")!
        .dispatch("click");
      await untilTrue(
        () =>
          rowNamed(main, "working") !== undefined &&
          rowNamed(main, "other") !== undefined,
      );

      expect(selectionWrites()).toEqual([[]]);
      expect(chipOf(main, "prod")!.attributes.get("aria-pressed")).toBe(
        "false",
      );
      expect(chipOf(main, "dev")!.attributes.get("aria-pressed")).toBe("false");
    }, 30_000);
  });
});

describe("remembering the same-account choice", () => {
  const tick = (): Promise<void> => new Promise((done) => setTimeout(done, 0));
  const currentTab = {
    id: 5,
    url: "https://210987654321-aaaa.ap-northeast-1.console.aws.amazon.com/console/home?region=ap-northeast-1",
  };
  const manualIniWith = (settings: string): string =>
    `[working]\naws_account_id = 210987654321\nrole_name = Role\n${settings}`;

  type Sent = {
    type?: string;
    requestId?: string;
    payload?: { rawIni?: string };
  };
  type Reply = (response: unknown) => void;

  let mounted: FakeElement | null = null;
  const everyNode = (): FakeElement[] => {
    const all: FakeElement[] = [];
    const walk = (node: FakeElement): void => {
      all.push(node);
      node.children.forEach(walk);
    };
    if (mounted) walk(mounted);
    walk((globalThis.document as unknown as { body: FakeElement }).body);
    return all;
  };
  const byId = (id: string): FakeElement | undefined =>
    everyNode().find((node) => node.id === id);

  const openPopup = async (
    manualIni: string | null,
    onActivate: (message: Sent, reply: Reply) => void,
  ): Promise<Sent[]> => {
    installFakeDocument();
    const main = new FakeElement("main");
    mounted = main;
    stub(main);
    const values: Record<string, unknown> = {
      "configuration.manualIni": manualIni ?? undefined,
    };
    const chromeStub = globalThis.chrome as unknown as {
      runtime: {
        sendMessage: (message: Sent, reply?: Reply) => Promise<unknown>;
      };
      storage: {
        local: { get: (key?: unknown) => Promise<Record<string, unknown>> };
      };
      tabs: { query: () => Promise<unknown[]> };
    };
    chromeStub.storage.local.get = async (key?: unknown) => {
      const wanted = typeof key === "string" ? key : "";
      if (wanted === "settings.ui")
        return { "settings.ui": { ...DEFAULT_UI_SETTINGS } };
      if (wanted === "configuration.manualIni" && values[wanted] !== undefined)
        return { [wanted]: values[wanted] };
      return {};
    };
    chromeStub.tabs.query = async () => [currentTab];
    const sent: Sent[] = [];
    chromeStub.runtime.sendMessage = (message, reply) => {
      sent.push(message);
      asked.push(String(message.type));
      if (message.type === "ACTIVATE_MANUAL_CONFIGURATION") {
        onActivate(message, reply!);
        return Promise.resolve(undefined);
      }
      const graph = resolveConfiguration(parseIni(manualIniWith("")));
      const answer =
        message.type === "GET_ACTIVE_CONFIGURATION"
          ? {
              protocolVersion: 1,
              requestId: message.requestId,
              ok: true,
              active: {
                schemaVersion: 1,
                rawIni: manualIniWith(""),
                revision: 1,
                graph,
                diagnostics: graph.diagnostics,
              },
            }
          : undefined;
      reply?.(answer);
      return Promise.resolve(answer);
    };
    await import("../src/popup");
    for (let ticks = 0; ticks < 50 && !row(); ticks++) await tick();
    return sent;
  };

  const row = (): FakeElement | undefined =>
    everyNode().find((node) => node.dataset.profileName === "working");

  const answerDialog = async (
    button: "same-account-add" | "same-account-move",
    remember: boolean,
  ): Promise<void> => {
    row()!.dispatch("click");
    for (let ticks = 0; ticks < 100; ticks++) {
      const dialog = byId("same-account-dialog");
      if (dialog?.open) break;
      await tick();
    }
    const dialog = byId("same-account-dialog")!;
    dialog.close = () => {
      dialog.open = false;
    };
    const checkbox = byId("same-account-remember")!;
    checkbox.checked = remember;
    byId(button)!.dispatch("click");
  };

  const rawIniSent = (sent: Sent[]): string | undefined =>
    sent.find((message) => message.type === "ACTIVATE_MANUAL_CONFIGURATION")
      ?.payload?.rawIni;

  it("writes the choice back and holds the switch until the write-back answers", async () => {
    let held: { reply: Reply; requestId?: string } | null = null;
    const sent = await openPopup(
      manualIniWith("[sws-settings]\nsame_account_entry = ask\n"),
      (message, reply) => {
        held = { reply, requestId: message.requestId };
      },
    );

    await answerDialog("same-account-move", true);
    await untilAsked("ACTIVATE_MANUAL_CONFIGURATION");

    expect(asked).toContain("ACTIVATE_MANUAL_CONFIGURATION");
    const rawIni = rawIniSent(sent)!;
    expect(rawIni).toMatch(/^same_account_entry = replace$/m);
    expect(rawIni).not.toContain("= ask");
    for (let ticks = 0; ticks < 50; ticks++) await tick();
    expect(asked).not.toContain("START_DIRECT_SWITCH");

    const release = held as { reply: Reply; requestId?: string } | null;
    release!.reply({
      protocolVersion: 1,
      requestId: release!.requestId,
      ok: true,
      active: null,
    });
    await untilAsked("START_DIRECT_SWITCH");

    expect(asked).toContain("START_DIRECT_SWITCH");
    expect(asked.indexOf("START_DIRECT_SWITCH")).toBeGreaterThan(
      asked.indexOf("ACTIVATE_MANUAL_CONFIGURATION"),
    );
  }, 30_000);

  it("writes the sort order chosen in the popup back to the config file", async () => {
    const sent = await openPopup(
      manualIniWith("[sws-settings]\nsame_account_entry = ask\n"),
      (message, reply) =>
        reply({
          protocolVersion: 1,
          requestId: message.requestId,
          ok: true,
          active: null,
        }),
    );

    const order = byId("profile-order")!;
    order.value = "usage";
    order.dispatch("change");
    await untilAsked("ACTIVATE_MANUAL_CONFIGURATION");

    expect(rawIniSent(sent)).toMatch(/^profile_order = usage$/m);
  }, 30_000);

  it("still switches when the write-back cannot be sent", async () => {
    const sent = await openPopup(
      manualIniWith("[sws-settings]\nsame_account_entry = ask\n"),
      (_message, reply) => reply(undefined),
    );

    await answerDialog("same-account-add", true);
    await untilAsked("START_DIRECT_SWITCH");

    expect(rawIniSent(sent)).toMatch(/^same_account_entry = add$/m);
    expect(asked).toContain("START_DIRECT_SWITCH");
  }, 30_000);

  it.each([
    {
      name: "remember is left unchecked",
      manualIni: manualIniWith("[sws-settings]\nsame_account_entry = ask\n"),
      remember: false,
    },
    {
      name: "the manual configuration repeats a section",
      manualIni: manualIniWith(
        "[sws-settings]\nsame_account_entry = ask\n[sws-settings]\nsame_account_entry = ask\n",
      ),
      remember: true,
    },
  ])(
    "switches without a write-back when $name",
    async ({ manualIni, remember }) => {
      await openPopup(manualIni, (_message, reply) => reply(undefined));

      await answerDialog("same-account-move", remember);
      await untilAsked("START_DIRECT_SWITCH");

      expect(asked).toContain("START_DIRECT_SWITCH");
      expect(asked).not.toContain("ACTIVATE_MANUAL_CONFIGURATION");
    },
    30_000,
  );
});
