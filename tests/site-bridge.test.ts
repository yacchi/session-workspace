import { describe, expect, it, vi } from "vitest";
import {
  answerSiteBridge,
  answerSiteBridgePage,
  isSiteBridgeSender,
  type SiteBridgeDeps,
} from "../src/background/site-bridge";
import { CONSOLE_ENHANCEMENTS } from "../src/domain/console-enhancements";
import {
  MAX_ORGANIZATION_DOCUMENT_BYTES,
  ORGANIZATION_DOCUMENT_VERSION,
  ORGANIZATION_SETTING_KEYS,
} from "../src/domain/organization-document";
import {
  MAX_SHARE_REQUESTS,
  SITE_BRIDGE_LIFETIME_MS,
  SiteBridgeRepository,
} from "../src/infrastructure/site-bridge-repository";

const EDITOR = "https://yacchi.github.io/session-workspace/setup/editor/";
const DOCUMENT = '{"version":1}';
const OPS = ["hello", "settings.request", "settings.result", "preview.open"];

const pageSender = (
  overrides: Partial<chrome.runtime.MessageSender> = {},
): chrome.runtime.MessageSender => ({
  tab: { id: 7, index: 2, windowId: 1 } as chrome.tabs.Tab,
  url: EDITOR,
  frameId: 0,
  documentId: "document-a",
  ...overrides,
});

const extensionSender = (page: string): chrome.runtime.MessageSender => ({
  id: "extension-id",
  url: `chrome-extension://extension-id/${page}`,
});

const setup = () => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: { runtime: { id: "extension-id" } },
  });
  const clock = { now: 1_000 };
  const stored: Record<string, unknown> = {};
  const repository = new SiteBridgeRepository(
    {
      get: async () => structuredClone(stored),
      set: async (items) => {
        Object.assign(stored, structuredClone(items));
      },
      remove: async () => undefined,
    },
    () => clock.now,
  );
  const openPage = vi.fn<SiteBridgeDeps["openPage"]>(async () => undefined);
  const ask = async (
    message: Record<string, unknown>,
    sender = pageSender(),
  ): Promise<Record<string, unknown> | null> =>
    isSiteBridgeSender(sender)
      ? answerSiteBridge({ type: "SITE_BRIDGE", ...message }, sender, {
          version: "9.9.9",
          repository,
          openPage,
        })
      : null;
  const request = async (sender = pageSender()): Promise<string> =>
    (await ask({ op: "settings.request" }, sender))!.ticket as string;
  const approve = (
    ticket: string,
    document = DOCUMENT,
    page = "options.html",
  ) =>
    answerSiteBridgePage(
      { type: "SITE_BRIDGE_SHARE_APPROVE", ticket, document },
      extensionSender(page),
      repository,
    );
  const decline = (ticket: string, sender = extensionSender("options.html")) =>
    answerSiteBridgePage(
      { type: "SITE_BRIDGE_SHARE_DECLINE", ticket },
      sender,
      repository,
    );
  const take = (id: string, sender = extensionSender("options.html")) =>
    answerSiteBridgePage(
      { type: "SITE_BRIDGE_DRAFT_TAKE", id },
      sender,
      repository,
    );
  const result = (ticket: unknown, sender = pageSender()) =>
    ask({ op: "settings.result", ticket }, sender);
  return {
    ask,
    request,
    approve,
    decline,
    take,
    result,
    openPage,
    clock,
    stored,
  };
};

const GONE = { ok: false, code: "GONE" };

describe("who may use the site bridge", () => {
  it.each([
    ["the setup page", {}],
    ["its root", { url: "https://yacchi.github.io/session-workspace/setup/" }],
  ])("answers %s", async (_name, overrides) => {
    expect(
      await setup().ask({ op: "hello" }, pageSender(overrides)),
    ).toMatchObject({ ok: true });
  });

  it.each([
    [
      "a page beside setup/",
      { url: "https://yacchi.github.io/session-workspace/setup-code/" },
    ],
    ["a page that climbs out", { url: `${EDITOR}../../admin.html` }],
    ["another origin", { url: "https://example.com/session-workspace/setup/" }],
    ["plain http", { url: EDITOR.replace("https", "http") }],
    ["a subframe", { frameId: 3 }],
    ["an unknown frame", { frameId: undefined }],
    ["no document id", { documentId: undefined }],
    ["no tab", { tab: undefined }],
    ["an extension", { id: "other-extension" }],
  ])(
    "does not answer %s, which cannot collect a ticket",
    async (_name, overrides) => {
      const { request, approve, result } = setup();
      const ticket = await request();
      await approve(ticket);
      expect(await result(ticket, pageSender(overrides))).toBeNull();
      expect(await result(ticket)).toMatchObject({ status: "approved" });
    },
  );
});

describe("site bridge replies", () => {
  it("says what it supports", async () => {
    expect(await setup().ask({ op: "hello", later: 1 })).toEqual({
      ok: true,
      version: "9.9.9",
      ops: OPS,
      document: {
        version: ORGANIZATION_DOCUMENT_VERSION,
        settings: ORGANIZATION_SETTING_KEYS,
        consoleEnhancements: CONSOLE_ENHANCEMENTS,
        maxBytes: MAX_ORGANIZATION_DOCUMENT_BYTES,
      },
    });
  });

  it.each(["settings.write", "toString", ""])(
    "answers the unknown op %j with the supported ones",
    async (op) => {
      expect(await setup().ask({ op })).toEqual({
        ok: false,
        code: "UNSUPPORTED",
        ops: OPS,
      });
    },
  );

  it("refuses a missing or mistyped field", async () => {
    const { ask, openPage } = setup();
    const invalid = { ok: false, code: "INVALID" };
    expect(await ask({})).toEqual(invalid);
    expect(await ask({ op: "settings.result" })).toEqual(invalid);
    expect(await ask({ op: "settings.result", ticket: 1 })).toEqual(invalid);
    expect(await ask({ op: "preview.open", document: {} })).toEqual(invalid);
    expect(openPage).not.toHaveBeenCalled();
  });

  it("refuses a draft it cannot show", async () => {
    const { ask, openPage } = setup();
    for (const [document, code] of [
      ["{", "DOCUMENT_INVALID"],
      ['{"version":2}', "DOCUMENT_NEWER"],
      [" ".repeat(MAX_ORGANIZATION_DOCUMENT_BYTES + 1), "DOCUMENT_TOO_LARGE"],
    ])
      expect(await ask({ op: "preview.open", document })).toEqual({
        ok: false,
        code,
      });
    expect(openPage).not.toHaveBeenCalled();
  });

  it("answers FAILED when the screen cannot be opened", async () => {
    const { ask, openPage } = setup();
    openPage.mockRejectedValue(new Error("no window"));
    expect(await ask({ op: "settings.request" })).toEqual({
      ok: false,
      code: "FAILED",
    });
  });
});

describe("a request for the settings", () => {
  it("opens the consent screen, and hands the document over once", async () => {
    const { ask, approve, result, openPage } = setup();
    const reply = await ask({ op: "settings.request", extra: true });
    const ticket = reply!.ticket as string;
    expect(reply).toEqual({ ok: true, ticket });
    expect(openPage).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 7 }),
      { kind: "share", payload: ticket },
    );
    expect(await result(ticket)).toEqual({ ok: true, status: "pending" });
    expect(await approve(ticket)).toEqual({ ok: true });
    const replies = await Promise.all([result(ticket), result(ticket)]);
    expect(replies).toEqual([
      { ok: true, status: "approved", document: DOCUMENT },
      GONE,
    ]);
  });

  it("keeps the ticket from another document in the same tab and from another tab", async () => {
    const { request, approve, result } = setup();
    const ticket = await request();
    await approve(ticket);
    expect(
      await result(ticket, pageSender({ documentId: "document-b" })),
    ).toEqual(GONE);
    expect(
      await result(ticket, pageSender({ tab: { id: 8 } as chrome.tabs.Tab })),
    ).toEqual(GONE);
    expect(await result(ticket)).toMatchObject({ status: "approved" });
  });

  it("reports a refusal once, and an answer cannot be changed", async () => {
    const { request, approve, decline, result } = setup();
    const ticket = await request();
    expect(await decline(ticket)).toEqual({ ok: true });
    expect(await approve(ticket)).toEqual({ ok: false });
    expect(await result(ticket)).toEqual({ ok: true, status: "declined" });
    expect(await result(ticket)).toEqual(GONE);
  });

  it("takes an answer from the options page only", async () => {
    const { request, approve, decline, result } = setup();
    const ticket = await request();
    expect(await approve(ticket, DOCUMENT, "popup.html")).toEqual({
      ok: false,
    });
    expect(await decline(ticket, pageSender())).toEqual({ ok: false });
    expect(await result(ticket)).toEqual({ ok: true, status: "pending" });
  });

  it("does not store an approval that is not an organization document", async () => {
    const { request, approve, result } = setup();
    const ticket = await request();
    expect(await approve(ticket, "{}")).toEqual({ ok: false });
    expect(await result(ticket)).toEqual({ ok: true, status: "pending" });
  });

  it("expires, and leaves nothing behind once it has", async () => {
    const { ask, request, approve, result, clock, stored } = setup();
    const ticket = await request();
    await approve(ticket, '{"version":1,"tagRules":[]}');
    clock.now += SITE_BRIDGE_LIFETIME_MS;
    expect(await result(ticket)).toEqual(GONE);
    await ask({ op: "hello" });
    expect(JSON.stringify(stored)).not.toContain("tagRules");
  });

  it("is replaced by a newer one from the same tab, and the number is capped", async () => {
    const { request, approve, result } = setup();
    const first = await request();
    const second = await request();
    expect(await approve(first)).toEqual({ ok: false });
    expect(await result(second)).toMatchObject({ status: "pending" });
    for (let id = 100; id < 100 + MAX_SHARE_REQUESTS; id += 1)
      await request(pageSender({ tab: { id } as chrome.tabs.Tab }));
    expect(await result(second)).toEqual(GONE);
  });
});

describe("a draft to preview", () => {
  it("is read once, by the options page only, before it expires", async () => {
    const { ask, take, openPage, clock } = setup();
    const open = async (): Promise<string> => {
      expect(await ask({ op: "preview.open", document: DOCUMENT })).toEqual({
        ok: true,
      });
      const [, link] = openPage.mock.lastCall!;
      expect(link.kind).toBe("preview");
      return link.payload;
    };
    const id = await open();
    expect(await take(id, extensionSender("popup.html"))).toEqual({
      ok: false,
    });
    expect(await take(id)).toEqual({ ok: true, document: DOCUMENT });
    expect(await take(id)).toEqual({ ok: false });
    const late = await open();
    clock.now += SITE_BRIDGE_LIFETIME_MS;
    expect(await take(late)).toEqual({ ok: false });
  });
});
