import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import { popupCopyEn } from "../src/locales/en/popup";
import { workerLivenessCopyEn } from "../src/locales/en/worker-liveness";

const EXTENSION_ID = "test-extension";
const DIAGNOSTICS_KEY = "configuration.provider.diagnostics";

const configurationOf = (names: readonly string[], revision = 1): unknown => {
  const rawIni = names
    .map(
      (name) =>
        `[${name}]\naws_account_id = 222222222222\nrole_name = ${name}\n`,
    )
    .join("\n");
  const graph = resolveConfiguration(parseIni(rawIni));
  return {
    schemaVersion: 1,
    rawIni,
    revision,
    graph,
    diagnostics: graph.diagnostics,
  };
};

type Message = {
  type: string;
  requestId: string;
  payload?: { step?: string };
};
type Respond = (response: unknown) => void;
type Reply = (message: Message, respond: Respond) => void;

const viewOf = (requestId: string, profileNames: readonly string[]) => ({
  protocolVersion: 2,
  requestId,
  ok: true,
  sections: [
    {
      kind: "sessions",
      rows: profileNames.map((name) => {
        const slot = `console.aws.amazon.com|222222222222-${name}`;
        return {
          rowId: slot,
          instance: { identitySlotKey: slot, activationEpoch: 1 },
          parent: null,
          depth: 0,
          route: "reissue",
          status: "active",
          attribution: "resolved",
          profileName: name,
          entryProfileName: name,
          resolution: "confirmed-current",
          accountId: "222222222222",
          principalLabel: "Role",
          expiresAt: null,
          commands: [{ kind: "START_SIGN_OUT", actionId: `token-${name}` }],
        };
      }),
    },
  ],
});

const boot = async (stored: unknown, reply: Reply) => {
  installFakeDocument();
  const main = new FakeElement("main");
  const surface = document as unknown as {
    querySelector: () => FakeElement;
    body: FakeElement;
  };
  surface.querySelector = () => main;
  surface.body = new FakeElement("body");
  const local: Record<string, unknown> = { "configuration.active": stored };
  const session: Record<string, unknown> = {};
  const changed: Array<(changes: object, area: string) => void> = [];
  const areaOf = (value: Record<string, unknown>) => ({
    get: async (key: string) => (value[key] ? { [key]: value[key] } : {}),
    set: async (items: object) => void Object.assign(value, items),
    remove: async () => undefined,
  });
  const sent: string[] = [];
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: EXTENSION_ID,
        getURL: (path: string) => `chrome-extension://${EXTENSION_ID}/${path}`,
        sendMessage: (message: Message, respond?: Respond) => {
          sent.push(message.type);
          reply(message, respond ?? (() => undefined));
        },
        onMessage: { addListener: () => undefined },
      },
      storage: {
        local: areaOf(local),
        sync: areaOf({}),
        session: areaOf(session),
        onChanged: {
          addListener: (listener: (typeof changed)[number]) =>
            changed.push(listener),
        },
      },
      tabs: { query: async () => [], create: async () => ({ id: 1 }) },
      windows: { getCurrent: async () => ({ id: 1, incognito: false }) },
      permissions: { contains: async () => true },
      i18n: { getUILanguage: () => "en" },
    },
  });
  await import("../src/popup");
  const nodes = (): FakeElement[] => {
    const all: FakeElement[] = [];
    const walk = (node: FakeElement): void => {
      all.push(node);
      node.children.forEach(walk);
    };
    walk(main);
    return all;
  };
  const rows = () => nodes().filter((node) => node.dataset.profileName);
  return {
    main,
    sent,
    rows,
    drawn: () =>
      rows().map(
        (row) =>
          `${row.className.includes("session-row") ? "session" : "role"}:${row.dataset.profileName}`,
      ),
    status: () => nodes().find((node) => node.id === "status")!.textContent,
    list: () => nodes().find((node) => node.tagName === "ul")!,
    codes: () =>
      ((session[DIAGNOSTICS_KEY] ?? []) as Array<{ code: string }>).map(
        (event) => event.code,
      ),
    store: (value: unknown) => {
      local["configuration.active"] = value;
      for (const listener of changed)
        listener({ "configuration.active": {} }, "local");
    },
  };
};

const silent: Reply = () => undefined;
const answering =
  (held: number | null, observed: number | "fails"): Reply =>
  (message, respond) => {
    if (message.type !== "GET_SESSION_VIEW") return;
    if (message.payload?.step === "held") {
      if (held !== null)
        setTimeout(() => respond(viewOf(message.requestId, ["alpha"])), held);
      return;
    }
    if (observed === "fails") setTimeout(() => respond(undefined), 100);
    else
      setTimeout(() => respond(viewOf(message.requestId, ["beta"])), observed);
  };

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  removeFakeDocument();
  vi.resetModules();
});

describe("the popup shows what the browser holds", () => {
  it("draws the stored roles before the worker says anything", async () => {
    const popup = await boot(configurationOf(["alpha", "beta"]), silent);
    await vi.advanceTimersByTimeAsync(50);

    expect(popup.main.hidden).toBe(false);
    expect(popup.drawn()).toEqual(["role:alpha", "role:beta"]);
    expect(popup.status()).toBe("");
    expect(popup.codes()).toContain("POPUP_LISTED");
    expect(popup.codes()).not.toContain("POPUP_SESSIONS_OBSERVED");
  });

  it("adds the held sessions, then the observed ones", async () => {
    const popup = await boot(
      configurationOf(["alpha", "beta"]),
      answering(50, 3_000),
    );
    await vi.advanceTimersByTimeAsync(100);
    expect(popup.drawn()).toEqual(["session:alpha", "role:beta"]);

    await vi.advanceTimersByTimeAsync(3_000);
    expect(popup.drawn()).toEqual(["session:beta", "role:alpha"]);
    expect(popup.codes()).toContain("POPUP_SESSIONS_OBSERVED");
  });

  it.each([
    ["ignores a held answer later than the observed one", 500, 100, "beta"],
    [
      "keeps the held sessions when the observed answer fails",
      50,
      "fails",
      "alpha",
    ],
  ] as const)("%s", async (_name, held, observed, running) => {
    const popup = await boot(
      configurationOf(["alpha", "beta"]),
      answering(held, observed),
    );
    await vi.advanceTimersByTimeAsync(1_000);
    expect(popup.drawn()[0]).toBe(`session:${running}`);
  });

  it("redraws for a configuration stored later, and not for an equal one", async () => {
    const popup = await boot(configurationOf(["alpha"]), silent);
    await vi.advanceTimersByTimeAsync(50);
    const [row] = popup.rows();

    popup.store(configurationOf(["alpha"], 2));
    await vi.advanceTimersByTimeAsync(50);
    expect(popup.rows()[0]).toBe(row);

    popup.store(configurationOf(["alpha", "beta"], 3));
    await vi.advanceTimersByTimeAsync(50);
    expect(popup.drawn()).toEqual(["role:alpha", "role:beta"]);
  });

  it("does not call an unreadable configuration empty", async () => {
    const popup = await boot({ schemaVersion: 99 }, silent);
    await vi.advanceTimersByTimeAsync(50);

    expect(popup.list().textContent).toContain(
      popupCopyEn.configurationUnreadable,
    );
    expect(popup.status()).toBe(popupCopyEn.configurationUnable);
  });

  it("keeps the roles beside the notice and answers a press with it", async () => {
    const popup = await boot(configurationOf(["alpha"]), silent);
    await vi.advanceTimersByTimeAsync(50);
    popup.rows()[0].dispatch("click");
    await vi.advanceTimersByTimeAsync(5_100);
    expect(popup.drawn()).toEqual(["role:alpha"]);
    expect(popup.status()).toBe(workerLivenessCopyEn.unresponsive);

    const switches = () =>
      popup.sent.filter((type) => type === "START_DIRECT_SWITCH").length;
    const before = switches();
    popup.rows()[0].dispatch("click");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(popup.status()).toBe(workerLivenessCopyEn.unresponsive);
    expect(switches()).toBe(before);
  });
});
