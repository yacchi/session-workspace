import { afterEach, describe, expect, it, vi } from "vitest";
import { ChromeRenewalBrowser } from "../src/background/message-router";

// THE ADAPTER THAT RENEWS AN ISSUED SESSION, which had no test of its own.
//
// It is three lines and every one of them decides what the reader is told. The
// path they sit on — renewal by re-issue — is the one that spent 2026-08-22
// dying silently, and this file (message-router.ts, 2837 lines) is where two of
// the three defects were.

const listing = { read: async () => ({ kind: "absent" as const }) };

describe("renewing by issuing again", () => {
  it("answers with the moment it was renewed", async () => {
    vi.setSystemTime(new Date(1_700_000_000_000));
    const browser = new ChromeRenewalBrowser(
      async () => null,
      listing,
      async () => ({ ok: true }),
    );

    expect(
      await browser.reissue({ profileName: "renew-sandbox-admin" }),
    ).toEqual({
      ok: true,
      renewedAt: 1_700_000_000_000,
      expiresAt: null,
    });
    vi.useRealTimers();
  });

  // THE EXPIRY THE ISSUER GAVE, carried rather than dropped.
  //
  // A Console with no session list publishes no expiry anywhere, so this is the
  // only answer to "when does the session that was just made end". Dropping it
  // left the record holding the REPLACED session's expiry, which is in the
  // past, which is due — and the alarm fired again. 実測 2026-08-22 §13.
  it("carries the expiry the issuer gave", async () => {
    const browser = new ChromeRenewalBrowser(
      async () => null,
      listing,
      async () => ({ ok: true, expiresAt: 1_700_003_600_000 }),
    );

    expect(
      await browser.reissue({ profileName: "renew-sandbox-admin" }),
    ).toMatchObject({ ok: true, expiresAt: 1_700_003_600_000 });
  });

  it("passes the issuer's own reason through", async () => {
    const browser = new ChromeRenewalBrowser(
      async () => null,
      listing,
      async () => ({ ok: false, code: "TARGET_NOT_CONFIGURED" }),
    );

    expect(
      await browser.reissue({ profileName: "renew-sandbox-admin" }),
    ).toEqual({ ok: false, code: "TARGET_NOT_CONFIGURED" });
  });

  // A refusal with nothing to say is still a refusal, and it must not arrive as
  // `undefined` — the renewal coordinator reports whatever code it is given.
  it("names the refusal even when the issuer does not", async () => {
    const browser = new ChromeRenewalBrowser(
      async () => null,
      listing,
      async () => ({ ok: false }),
    );

    expect(
      await browser.reissue({ profileName: "renew-sandbox-admin" }),
    ).toEqual({ ok: false, code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED" });
  });

  // The profile it was asked about, not one it worked out for itself.
  it("asks the issuer about the profile it was given", async () => {
    const asked: string[] = [];
    const browser = new ChromeRenewalBrowser(
      async () => null,
      listing,
      async (profileName) => {
        asked.push(profileName);
        return { ok: true };
      },
    );

    await browser.reissue({ profileName: "renew-acme-admin" });

    expect(asked).toEqual(["renew-acme-admin"]);
  });
});

// THE TAB THE OTHER RENEWAL PATH DRIVES.
//
// A Console that cannot renew in place needs a page to post the switch from,
// and the extension opens one out of the reader's way. Every step of that is a
// chrome.tabs call whose failure means something different, and none of them
// had a test: the tab that will not open, the tab the reader closed while the
// record was being written, and the page that refuses the request.

const stubTabs = (options: {
  create?: () => Promise<{ id?: number }>;
  update?: () => Promise<void>;
  remove?: () => Promise<void>;
  answer?: (message: { requestId: string; type: string }) => unknown;
}): { created: unknown[]; updated: unknown[]; removed: number[] } => {
  const created: unknown[] = [];
  const updated: unknown[] = [];
  const removed: number[] = [];
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: { id: "test-extension" },
      tabs: {
        create: async (info: unknown) => {
          created.push(info);
          return options.create ? options.create() : { id: 42 };
        },
        update: async (id: number, info: unknown) => {
          updated.push([id, info]);
          if (options.update) await options.update();
        },
        remove: async (id: number) => {
          removed.push(id);
          if (options.remove) await options.remove();
        },
        sendMessage: async (
          _id: number,
          message: { requestId: string; type: string },
        ) => options.answer?.(message),
      },
    },
  });
  return { created, updated, removed };
};

describe("the temporary tab a renewal drives", () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "chrome");
  });

  it("opens it blank and out of the way", async () => {
    const { created } = stubTabs({});
    const browser = new ChromeRenewalBrowser(
      async () => null,
      listing,
      async () => ({ ok: true }),
    );

    expect(await browser.openTemporaryTab()).toBe(42);
    // Blank, because nothing about it is a renewal until the record that
    // claims it exists; inactive, because nobody asked to be taken anywhere.
    expect(created).toEqual([{ url: "about:blank", active: false }]);
  });

  it("answers null when the browser will not open one", async () => {
    stubTabs({
      create: async () => {
        throw new Error("no window");
      },
    });
    const browser = new ChromeRenewalBrowser(
      async () => null,
      listing,
      async () => ({ ok: true }),
    );

    expect(await browser.openTemporaryTab()).toBeNull();
  });

  // The reader closed it in the moment it took to write the record down.
  it("reports a navigation to a tab that is gone, rather than throwing", async () => {
    stubTabs({
      update: async () => {
        throw new Error("No tab with id");
      },
    });
    const browser = new ChromeRenewalBrowser(
      async () => null,
      listing,
      async () => ({ ok: true }),
    );

    expect(await browser.navigateTemporaryTab(42, "https://example.com/")).toBe(
      false,
    );
  });

  it("tells apart a refusal to authorise from an incompatible sign-in", async () => {
    const payload = { locale: "en" } as never;
    const rejected = new ChromeRenewalBrowser(
      async () => null,
      listing,
      async () => ({ ok: true }),
    );
    stubTabs({
      answer: (message) => ({
        protocolVersion: 1,
        requestId: message.requestId,
        ok: false,
        code: "AUTHORIZATION_REJECTED",
      }),
    });
    expect(await rejected.prepareAutomaticRenewal(42, payload)).toEqual({
      rejection: "authorization-rejected",
    });

    stubTabs({
      answer: (message) => ({
        protocolVersion: 1,
        requestId: message.requestId,
        ok: false,
        code: "FORM_INCOMPATIBLE",
      }),
    });
    expect(await rejected.prepareAutomaticRenewal(42, payload)).toEqual({
      rejection: "signin-incompatible",
    });
  });

  it("closing a tab that is already gone is not a failure", async () => {
    const { removed } = stubTabs({
      remove: async () => {
        throw new Error("No tab with id");
      },
    });
    const browser = new ChromeRenewalBrowser(
      async () => null,
      listing,
      async () => ({ ok: true }),
    );

    await expect(browser.closeTemporaryTab(42)).resolves.toBeUndefined();
    expect(removed).toEqual([42]);
  });
});
