import { describe, expect, it } from "vitest";

import {
  type ApprovalNotice,
  decodeApprovalNotice,
  encodeApprovalNotice,
  pressedTargetOf,
  signInReasonOf,
} from "../src/domain/approval-notice";

const AUTHORIZE_URL =
  "https://oidc.ap-northeast-1.amazonaws.com/authorize?response_type=code&client_id=example-client&state=example-state&code_challenge=example-challenge";
const NEXT_ENCODED = encodeURIComponent(AUTHORIZE_URL);

const notice = (overrides: Partial<ApprovalNotice> = {}): ApprovalNotice => ({
  target: { profileName: "dev", roleName: null, account: null },
  reason: "not-kept",
  authorizeUrl: AUTHORIZE_URL,
  ...overrides,
});

const VALID_FRAGMENT = `v=2&profile=dev&reason=not-kept&next=${NEXT_ENCODED}`;

describe("signInReasonOf", () => {
  it.each([
    {
      label: "a never-connected browser",
      authState: "not-connected",
      signedInBefore: false,
      expected: "first-sign-in",
    },
    {
      label: "an expired sign-in from a browser that never signed in before",
      authState: "expired",
      signedInBefore: false,
      expected: null,
    },
    {
      label: "an expired sign-in",
      authState: "expired",
      signedInBefore: true,
      expected: null,
    },
    {
      label: "a sign-in lost to a restart",
      authState: "not-connected",
      signedInBefore: true,
      expected: "not-kept",
    },
    {
      label: "a connected browser that signed in before",
      authState: "connected",
      signedInBefore: true,
      expected: "required",
    },
    {
      label: "a connected browser that never signed in before",
      authState: "connected",
      signedInBefore: false,
      expected: "required",
    },
  ] as const)(
    "gives $expected for $label",
    ({ authState, signedInBefore, expected }) => {
      expect(signInReasonOf({ authState, signedInBefore })).toBe(expected);
    },
  );
});

describe("pressedTargetOf", () => {
  it("takes the role and the account name from the profile", () => {
    expect(
      pressedTargetOf("dev", {
        roleName: "Admin",
        accountName: "Prod",
        accountRef: "210987654321",
      }),
    ).toEqual({ profileName: "dev", roleName: "Admin", account: "Prod" });
  });

  it("falls back to the account reference when the account name is empty", () => {
    expect(
      pressedTargetOf("dev", {
        roleName: "Admin",
        accountName: "",
        accountRef: "210987654321",
      }).account,
    ).toBe("210987654321");
  });

  it("reports no account when neither the account name nor the reference is set", () => {
    expect(
      pressedTargetOf("dev", {
        roleName: "Admin",
        accountName: null,
        accountRef: "",
      }).account,
    ).toBeNull();
  });

  it("reports no role when the role name is empty", () => {
    expect(
      pressedTargetOf("dev", {
        roleName: "",
        accountName: "Prod",
        accountRef: "210987654321",
      }).roleName,
    ).toBeNull();
  });

  it("names only the profile when the profile is absent", () => {
    expect(pressedTargetOf("dev", undefined)).toEqual({
      profileName: "dev",
      roleName: null,
      account: null,
    });
  });

  it("keeps a 256-code-point profile name whole", () => {
    const name = "a".repeat(256);
    expect(pressedTargetOf(name, undefined).profileName).toBe(name);
  });

  it("cuts a 257-character profile name to 255 characters and an ellipsis", () => {
    expect(pressedTargetOf("a".repeat(257), undefined).profileName).toBe(
      "a".repeat(255) + "…",
    );
  });

  it("cuts an astral profile name on code point boundaries, never inside a surrogate pair", () => {
    expect(pressedTargetOf("😀".repeat(500), undefined).profileName).toBe(
      "😀".repeat(255) + "…",
    );
  });
});

describe("encodeApprovalNotice and decodeApprovalNotice", () => {
  it("round-trips a notice with no role or account", () => {
    const original = notice();
    const fragment = encodeApprovalNotice(original);
    expect(fragment).not.toBeNull();
    expect(decodeApprovalNotice(fragment as string)).toEqual(original);
  });

  it("omits the role and account keys when they are null", () => {
    const fragment = encodeApprovalNotice(notice()) as string;
    const params = new URLSearchParams(fragment);
    expect(params.has("role")).toBe(false);
    expect(params.has("account")).toBe(false);
  });

  it("round-trips a notice with a role and an account", () => {
    const original = notice({
      target: { profileName: "dev", roleName: "Admin", account: "Prod" },
    });
    const fragment = encodeApprovalNotice(original);
    expect(decodeApprovalNotice(fragment as string)).toEqual(original);
  });

  it("decodes a fragment that keeps its leading #", () => {
    const fragment = encodeApprovalNotice(notice()) as string;
    expect(decodeApprovalNotice(`#${fragment}`)).toEqual(notice());
  });

  it("keeps the next URL as the caller gave it", () => {
    const original = notice({
      authorizeUrl: "https://x.example/",
    });
    const fragment = encodeApprovalNotice(original);
    expect(decodeApprovalNotice(fragment as string)).toEqual(original);
  });

  it("round-trips a long profile name that pressedTargetOf has cut", () => {
    const original = notice({
      target: pressedTargetOf("a".repeat(500), undefined),
    });
    const fragment = encodeApprovalNotice(original);
    expect(fragment).not.toBeNull();
    expect(decodeApprovalNotice(fragment as string)).toEqual(original);
  });

  it("round-trips an astral profile name that pressedTargetOf has cut", () => {
    const original = notice({
      target: pressedTargetOf("😀".repeat(500), undefined),
    });
    const fragment = encodeApprovalNotice(original);
    expect(fragment).not.toBeNull();
    expect(decodeApprovalNotice(fragment as string)).toEqual(original);
  });

  it.each([
    {
      label: "an http next URL",
      change: { authorizeUrl: "http://x.example/" },
    },
    {
      label: "a javascript next URL",
      change: { authorizeUrl: "javascript:alert(1)" },
    },
    {
      label: "an unparsable next URL",
      change: { authorizeUrl: "not a url" },
    },
    {
      label: "an authorizeUrl over 4096 characters",
      change: {
        authorizeUrl: "https://x.example/" + "a".repeat(4096),
      },
    },
    {
      label: "an empty profile name",
      change: { target: { profileName: "", roleName: null, account: null } },
    },
    {
      label: "an empty role name",
      change: { target: { profileName: "dev", roleName: "", account: null } },
    },
    {
      label: "a profile name of 257 code points built by hand",
      change: {
        target: { profileName: "a".repeat(257), roleName: null, account: null },
      },
    },
    {
      label: "a profile name holding a lone surrogate",
      change: {
        target: { profileName: "\uD800", roleName: null, account: null },
      },
    },
  ])("encodes to null for $label", ({ change }) => {
    expect(encodeApprovalNotice(notice(change))).toBeNull();
  });

  it("encodes and round-trips a realistic authorize URL", () => {
    const state = "s".repeat(43);
    const codeChallenge = "c".repeat(43);
    const authorizeUrl = `https://oidc.ap-northeast-1.amazonaws.com/authorize?response_type=code&client_id=example-client&state=${state}&code_challenge=${codeChallenge}`;
    const original = notice({ authorizeUrl });
    const fragment = encodeApprovalNotice(original);

    expect(fragment).not.toBeNull();
    expect(decodeApprovalNotice(fragment as string)).toEqual(original);
  });

  it.each([
    { length: 4096, expected: true },
    { length: 4097, expected: false },
  ])(
    "handles an https authorize URL of $length characters",
    ({ length, expected }) => {
      const prefix = "https://x.example/";
      const authorizeUrl = prefix + "a".repeat(length - prefix.length);
      const fragment = encodeApprovalNotice(notice({ authorizeUrl }));

      expect(fragment !== null).toBe(expected);
    },
  );
});

describe("decodeApprovalNotice rejections", () => {
  it.each([
    { label: "an empty fragment", fragment: "" },
    {
      label: "a version of 1",
      fragment: VALID_FRAGMENT.replace("v=2", "v=1"),
    },
    {
      label: "a version other than 2",
      fragment: VALID_FRAGMENT.replace("v=2", "v=3"),
    },
    {
      label: "a fragment that still carries code",
      fragment: `${VALID_FRAGMENT}&code=ABCD-EFGH`,
    },
    {
      label: "a missing version",
      fragment: VALID_FRAGMENT.replace("v=2&", ""),
    },
    { label: "an unknown key", fragment: `${VALID_FRAGMENT}&x=1` },
    {
      label: "a profile given twice",
      fragment: `${VALID_FRAGMENT}&profile=dev`,
    },
    {
      label: "an empty profile name",
      fragment: VALID_FRAGMENT.replace("profile=dev", "profile="),
    },
    {
      label: "a profile name of 257 code points",
      fragment: VALID_FRAGMENT.replace(
        "profile=dev",
        `profile=${"a".repeat(257)}`,
      ),
    },
    { label: "an empty role", fragment: `${VALID_FRAGMENT}&role=` },
    {
      label: "an unknown reason",
      fragment: VALID_FRAGMENT.replace("reason=not-kept", "reason=unknown"),
    },
    {
      label: "the removed reason expired",
      fragment: VALID_FRAGMENT.replace("reason=not-kept", "reason=expired"),
    },
    {
      label: "an http next URL",
      fragment: VALID_FRAGMENT.replace(
        `next=${NEXT_ENCODED}`,
        `next=${encodeURIComponent("http://x.example/")}`,
      ),
    },
    {
      label: "a javascript next URL",
      fragment: VALID_FRAGMENT.replace(
        `next=${NEXT_ENCODED}`,
        `next=${encodeURIComponent("javascript:alert(1)")}`,
      ),
    },
    {
      label: "an unparsable next URL",
      fragment: VALID_FRAGMENT.replace(
        `next=${NEXT_ENCODED}`,
        `next=${encodeURIComponent("not a url")}`,
      ),
    },
    {
      label: "an authorize URL over 4096 characters",
      fragment: VALID_FRAGMENT.replace(
        `next=${NEXT_ENCODED}`,
        `next=${encodeURIComponent("https://x.example/" + "a".repeat(4096))}`,
      ),
    },
    {
      label: "a missing profile",
      fragment: VALID_FRAGMENT.replace("profile=dev&", ""),
    },
    {
      label: "a missing reason",
      fragment: VALID_FRAGMENT.replace("reason=not-kept&", ""),
    },
    {
      label: "a missing next URL",
      fragment: VALID_FRAGMENT.replace(`&next=${NEXT_ENCODED}`, ""),
    },
  ])("rejects a fragment with $label", ({ fragment }) => {
    expect(decodeApprovalNotice(fragment)).toBeNull();
  });
});
