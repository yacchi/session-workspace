import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  approvalNoticeCopy,
  renderApprovalNotice,
} from "../src/application/approval-notice-view";
import type { LifecycleLocale } from "../src/application/lifecycle-view-controller";
import type {
  ApprovalNotice,
  SignInReason,
} from "../src/domain/approval-notice";
import {
  type FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const SIGN_IN_REASONS: SignInReason[] = [
  "first-sign-in",
  "not-kept",
  "required",
];

const AUTHORIZE_URL =
  "https://oidc.ap-northeast-1.amazonaws.com/authorize?response_type=code&client_id=example-client";

const notice = (overrides: Partial<ApprovalNotice> = {}): ApprovalNotice => ({
  target: {
    profileName: "dev-admin",
    roleName: "AdministratorAccess",
    account: "210987654321",
  },
  reason: "not-kept",
  authorizeUrl: AUTHORIZE_URL,
  ...overrides,
});

const fakeDocument = () => globalThis.document as unknown as Document;

const byClass = (root: FakeElement, name: string): FakeElement[] => {
  const found: FakeElement[] = [];
  for (const child of root.children) {
    if (child.className === name) found.push(child);
    found.push(...byClass(child, name));
  }
  return found;
};

const byId = (root: FakeElement, id: string): FakeElement | undefined => {
  for (const child of root.children) {
    if (child.id === id) return child;
    const inside = byId(child, id);
    if (inside) return inside;
  }
  return undefined;
};

const actions = () => ({
  approve: vi.fn<(url: string) => void>(),
  cancel: vi.fn<() => void>(),
});

const render = (
  value: ApprovalNotice | null,
  locale: LifecycleLocale,
  handlers = actions(),
) =>
  renderApprovalNotice(
    fakeDocument(),
    value,
    locale,
    handlers,
  ) as unknown as FakeElement;

describe("approval notice page", () => {
  beforeEach(() => {
    installFakeDocument();
  });

  afterEach(() => {
    removeFakeDocument();
  });

  it("shows a profile name containing markup as the same plain text", () => {
    const markup = "<img src=x onerror=alert(1)>";
    const root = render(
      notice({
        target: { profileName: markup, roleName: null, account: null },
      }),
      "en",
    );

    const values = byClass(root, "notice-target").flatMap((row) =>
      row.children.flatMap((p) => p.children.slice(1)),
    );
    expect(values.map((node) => node.textContent)).toContain(markup);
  });

  it("shows a cut profile name exactly as it was given, ellipsis included", () => {
    const cut = `${"a".repeat(255)}…`;
    const root = render(
      notice({ target: { profileName: cut, roleName: null, account: null } }),
      "en",
    );

    const values = byClass(root, "notice-target").flatMap((row) =>
      row.children.flatMap((p) => p.children.slice(1)),
    );
    expect(values.map((node) => node.textContent)).toContain(cut);
  });

  it("approve passes the authorize URL to approve and nothing to cancel", () => {
    const handlers = actions();
    const root = render(notice(), "ja", handlers);

    byId(root, "notice-approve")?.dispatch("click");

    expect(handlers.approve).toHaveBeenCalledTimes(1);
    expect(handlers.approve).toHaveBeenCalledWith(AUTHORIZE_URL);
    expect(handlers.cancel).not.toHaveBeenCalled();
  });

  it("cancel calls cancel and never approve", () => {
    const handlers = actions();
    const root = render(notice(), "ja", handlers);

    byId(root, "notice-cancel")?.dispatch("click");

    expect(handlers.cancel).toHaveBeenCalledTimes(1);
    expect(handlers.approve).not.toHaveBeenCalled();
  });

  it.each(SIGN_IN_REASONS)(
    "shows the sentence for the %s reason in ja",
    (reason) => {
      const root = render(notice({ reason }), "ja");
      const text = byClass(root, "notice-reason")[0]?.textContent;

      expect(text).toBe(approvalNoticeCopy("ja").reasons[reason]);
    },
  );

  it.each(SIGN_IN_REASONS)(
    "shows the sentence for the %s reason in en",
    (reason) => {
      const root = render(notice({ reason }), "en");
      const text = byClass(root, "notice-reason")[0]?.textContent;

      expect(text).toBe(approvalNoticeCopy("en").reasons[reason]);
    },
  );

  it("gives the five reasons five different sentences in each locale", () => {
    for (const locale of ["ja", "en"] as const) {
      const sentences = new Set(
        Object.values(approvalNoticeCopy(locale).reasons),
      );
      expect(sentences.size).toBe(SIGN_IN_REASONS.length);
    }
  });

  it("leaves out the role and account lines when they are null", () => {
    const root = render(
      notice({ target: { profileName: "dev", roleName: null, account: null } }),
      "en",
    );

    const target = byClass(root, "notice-target")[0];
    expect(target?.children).toHaveLength(2);
  });

  it("renders the ja buttons in ja and the en buttons in en", () => {
    const ja = render(notice(), "ja");
    const en = render(notice(), "en");

    expect(byId(ja, "notice-approve")?.textContent).toBe("AWS で承認する");
    expect(byId(ja, "notice-cancel")?.textContent).toBe("やめる");
    expect(byId(en, "notice-approve")?.textContent).toBe("Approve on AWS");
    expect(byId(en, "notice-cancel")?.textContent).toBe("Cancel");
  });

  it("claims nothing about an undecoded fragment but offers cancel", () => {
    const root = render(null, "en");

    expect(root.children.map((child) => child.tagName)).toEqual(["p", "div"]);
    expect(root.children[0]?.textContent).toBe(
      "This is not a notice this extension opened.",
    );
    expect(byId(root, "notice-cancel")?.textContent).toBe("Cancel");
    expect(byId(root, "notice-approve")).toBeUndefined();
    expect(byClass(root, "notice-reason")).toHaveLength(0);
    expect(byClass(root, "notice-target")).toHaveLength(0);
    expect(root.querySelectorAll("h1")).toHaveLength(0);
  });
});
