import { describe, expect, it, vi } from "vitest";
import {
  answerSetupLink,
  SETUP_LINK_CODE_MAX_LENGTH,
} from "../src/background/setup-link-messages";
import { encodeSetupCode } from "../src/domain/setup-code";

const PORTAL = "https://ssoins-sanitizedportalx.portal.ap-northeast-1.app.aws";
const PORTAL_PAYLOAD = `v=2&sso_start_url=${encodeURIComponent(PORTAL)}`;

const tab = { id: 7, index: 2 } as chrome.tabs.Tab;

const pageSender = (
  url: string,
  overrides: Partial<chrome.runtime.MessageSender> = {},
): chrome.runtime.MessageSender => ({
  tab,
  url,
  ...overrides,
});

const SETUP = "https://yacchi.github.io/session-workspace/setup/";

const deps = () => ({
  version: "9.9.9",
  openSetup: vi.fn(),
  openCheck: vi.fn(),
});

const HELLO = { type: "SETUP_LINK_HELLO" };
const open = (code: string) => ({ type: "SETUP_LINK_OPEN", code });

describe("setup link sender", () => {
  it.each([`${SETUP}`, `${SETUP}index.html`])(
    "answers the setup page %s",
    (url) => {
      expect(answerSetupLink(HELLO, pageSender(url), deps())).toEqual({
        ok: true,
        version: "9.9.9",
      });
    },
  );

  it.each([
    "https://yacchi.github.io/session-workspace/setup-code/",
    "https://yacchi.github.io/session-workspace/setup/../x",
    "https://yacchi.github.io/session-workspace/setup/other.html",
    "https://yacchi.github.io/session-workspace/setup",
    "https://example.com/session-workspace/setup/",
    "http://yacchi.github.io/session-workspace/setup/",
  ])("does not answer a page at %s", (url) => {
    expect(answerSetupLink(HELLO, pageSender(url), deps())).toBeNull();
  });

  it("does not answer a sender without a tab", () => {
    const sender = { url: SETUP } as chrome.runtime.MessageSender;
    expect(answerSetupLink(HELLO, sender, deps())).toBeNull();
  });

  it("does not answer another extension", () => {
    const sender = pageSender(SETUP, { id: "abcdefghijklmnop" });
    expect(answerSetupLink(HELLO, sender, deps())).toBeNull();
  });
});

describe("setup link messages", () => {
  it("opens the setup page next to the sender tab for a valid link", () => {
    const d = deps();
    expect(answerSetupLink(open(PORTAL_PAYLOAD), pageSender(SETUP), d)).toEqual(
      { ok: true },
    );
    expect(d.openSetup).toHaveBeenCalledTimes(1);
    expect(d.openSetup).toHaveBeenCalledWith(tab, PORTAL_PAYLOAD);
  });

  it("accepts the compact setup code and the whole link", () => {
    const d = deps();
    const compact = encodeSetupCode(PORTAL_PAYLOAD);
    expect(answerSetupLink(open(compact), pageSender(SETUP), d)).toEqual({
      ok: true,
    });
    expect(
      answerSetupLink(
        open(`https://yacchi.github.io/session-workspace/setup/#${compact}`),
        pageSender(SETUP),
        d,
      ),
    ).toEqual({ ok: true });
    expect(d.openSetup).toHaveBeenCalledTimes(2);
    expect(d.openSetup).toHaveBeenLastCalledWith(tab, PORTAL_PAYLOAD);
  });

  it("opens nothing for an invalid link", () => {
    const d = deps();
    expect(answerSetupLink(open("v=1&bogus=1"), pageSender(SETUP), d)).toEqual({
      ok: false,
      code: "SETUP_LINK_INVALID",
    });
    expect(d.openSetup).not.toHaveBeenCalled();
  });

  it("opens nothing for a link from a newer version", () => {
    const d = deps();
    expect(
      answerSetupLink(open("v=4&sso_start_url=x"), pageSender(SETUP), d),
    ).toEqual({ ok: false, code: "SETUP_LINK_NEWER" });
    expect(d.openSetup).not.toHaveBeenCalled();
  });

  it("refuses a link longer than the message limit", () => {
    const d = deps();
    const code = `${PORTAL_PAYLOAD}&pad=${"x".repeat(SETUP_LINK_CODE_MAX_LENGTH)}`;
    expect(answerSetupLink(open(code), pageSender(SETUP), d)).toEqual({
      ok: false,
      code: "SETUP_LINK_INVALID",
    });
    expect(d.openSetup).not.toHaveBeenCalled();
  });

  it("refuses a message with an unknown key or an unknown type", () => {
    const d = deps();
    expect(
      answerSetupLink({ ...HELLO, extra: 1 }, pageSender(SETUP), d),
    ).toEqual({ ok: false, code: "SETUP_LINK_INVALID" });
    expect(
      answerSetupLink({ type: "SETUP_LINK_OPEN" }, pageSender(SETUP), d),
    ).toEqual({ ok: false, code: "SETUP_LINK_INVALID" });
    expect(
      answerSetupLink({ type: "SOMETHING_ELSE" }, pageSender(SETUP), d),
    ).toEqual({ ok: false, code: "SETUP_LINK_INVALID" });
    expect(d.openSetup).not.toHaveBeenCalled();
  });
});

describe("setup link check", () => {
  const check = (code: string) => ({ type: "SETUP_LINK_CHECK", code });

  it("opens the check page next to the sender tab and replies with ok only", () => {
    const d = deps();
    const reply = answerSetupLink(check(PORTAL_PAYLOAD), pageSender(SETUP), d);
    expect(reply).toEqual({ ok: true });
    expect(Object.keys(reply ?? {})).toEqual(["ok"]);
    expect(d.openCheck).toHaveBeenCalledTimes(1);
    expect(d.openCheck).toHaveBeenCalledWith(tab, PORTAL_PAYLOAD);
    expect(d.openSetup).not.toHaveBeenCalled();
  });

  it("accepts the compact setup code and the whole link", () => {
    const d = deps();
    const compact = encodeSetupCode(PORTAL_PAYLOAD);
    expect(answerSetupLink(check(compact), pageSender(SETUP), d)).toEqual({
      ok: true,
    });
    expect(
      answerSetupLink(
        check(`https://yacchi.github.io/session-workspace/setup/#${compact}`),
        pageSender(SETUP),
        d,
      ),
    ).toEqual({ ok: true });
    expect(d.openCheck).toHaveBeenLastCalledWith(tab, PORTAL_PAYLOAD);
  });

  it("opens nothing for an invalid or newer link, and replies with the code only", () => {
    const d = deps();
    expect(answerSetupLink(check("v=1&bogus=1"), pageSender(SETUP), d)).toEqual(
      { ok: false, code: "SETUP_LINK_INVALID" },
    );
    expect(
      answerSetupLink(check("v=4&sso_start_url=x"), pageSender(SETUP), d),
    ).toEqual({ ok: false, code: "SETUP_LINK_NEWER" });
    expect(d.openCheck).not.toHaveBeenCalled();
  });

  it("refuses a link longer than the message limit and a message with extra keys", () => {
    const d = deps();
    const code = `${PORTAL_PAYLOAD}&pad=${"x".repeat(SETUP_LINK_CODE_MAX_LENGTH)}`;
    expect(answerSetupLink(check(code), pageSender(SETUP), d)).toEqual({
      ok: false,
      code: "SETUP_LINK_INVALID",
    });
    expect(
      answerSetupLink(
        { ...check(PORTAL_PAYLOAD), extra: 1 },
        pageSender(SETUP),
        d,
      ),
    ).toEqual({ ok: false, code: "SETUP_LINK_INVALID" });
    expect(d.openCheck).not.toHaveBeenCalled();
  });

  it("answers nothing to a sender other than the setup page", () => {
    const d = deps();
    expect(
      answerSetupLink(
        check(PORTAL_PAYLOAD),
        pageSender("https://example.com/setup/"),
        d,
      ),
    ).toBeNull();
    expect(
      answerSetupLink(
        check(PORTAL_PAYLOAD),
        {
          url: SETUP,
          tab,
          id: "abcdefghijklmnop",
        } as chrome.runtime.MessageSender,
        d,
      ),
    ).toBeNull();
    expect(d.openCheck).not.toHaveBeenCalled();
  });
});
