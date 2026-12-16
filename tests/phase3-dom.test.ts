import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  SwitchRoleDomAdapter,
  type SwitchRoleDocument,
  type SwitchRoleElement,
} from "../src/content/signin/switch-role-dom-adapter";
import { startSwitchRoleContent } from "../src/content/signin/switch-role-content-script";
import type { IdentitySlotKey } from "../src/domain/session";

const contentWithEnglishCopy = (path: string): string => {
  const source = readFileSync(path, "utf8");
  const copies = [
    ...source.matchAll(/from\s+"(\.\.\/\.\.\/locales\/en\/[^"]+)"/g),
  ].map((match) =>
    readFileSync(resolve(dirname(path), `${match[1]}.ts`), "utf8"),
  );
  return [source, ...copies].join("\n");
};

class ElementFake implements SwitchRoleElement {
  id?: string;
  value?: string;
  checked?: boolean;
  textContent: string | null = "";
  clicks = 0;
  events: string[] = [];
  form: SwitchRoleElement | null = null;
  attrs = new Map<string, string>();
  queries = new Map<string, SwitchRoleElement | null>();
  lists = new Map<string, SwitchRoleElement[]>();

  constructor(input: Partial<ElementFake> = {}) {
    Object.assign(this, input);
  }
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
  querySelector(selector: string): SwitchRoleElement | null {
    return this.queries.get(selector) ?? null;
  }
  querySelectorAll(selector: string): ArrayLike<SwitchRoleElement> {
    return this.lists.get(selector) ?? [];
  }
  closest(selector: string): SwitchRoleElement | null {
    return selector === "form" ? this.form : null;
  }
  click(): void {
    this.clicks++;
    this.checked = true;
  }
  dispatchEvent(event: Event): boolean {
    this.events.push(event.type);
    return true;
  }
}

const sourceKey = "console.aws.amazon.com|expected-source" as IdentitySlotKey;
const otherKey = "console.aws.amazon.com|other-source" as IdentitySlotKey;
const card = (key: IdentitySlotKey, checked = false) => {
  const opaque = key.split("|")[1];
  const radio = new ElementFake({ value: opaque, checked });
  radio.attrs.set("value", opaque);
  const link = new ElementFake();
  link.attrs.set(
    "href",
    `https://signin.aws.amazon.com/sessions/${opaque}/authorize`,
  );
  const result = new ElementFake({ id: `card-${opaque}` });
  result.queries.set("input[type='radio']", radio);
  result.queries.set("a[href*='/sessions/']", link);
  return { card: result, radio };
};
const documentFake = (
  cards: SwitchRoleElement[],
  fields: Record<string, SwitchRoleElement | null>,
  colors: SwitchRoleElement[] = [],
  href = "https://signin.aws.amazon.com/switchrole?account=222222222222",
): SwitchRoleDocument => {
  const selector = new ElementFake();
  selector.lists.set("[id^='card-']", cards);
  return {
    location: { href } as Location,
    querySelector: (query) =>
      query === "#session-selector" ? selector : (fields[query] ?? null),
    querySelectorAll: (query) =>
      query === "input[name='color']" ? colors : [],
  };
};
const preparation = {
  transitionId: "transition",
  sourceIdentitySlotKey: sourceKey,
  accountRef: "222222222222",
  roleName: "path/WorkingRole",
  displayName: "Production display",
  color: "#aabbcc",
};

describe("Phase 3 native Switch Role adapter", () => {
  it("selects the exact configured source, verifies target, and never submits", () => {
    const other = card(otherKey, true);
    const expected = card(sourceKey, false);
    const account = new ElementFake({ value: "222222222222" });
    const role = new ElementFake({ value: "path/WorkingRole" });
    const display = new ElementFake({ value: "" });
    const color = new ElementFake({ value: "#aabbcc", checked: false });
    const final = new ElementFake();
    const form = new ElementFake();
    account.form = form;
    role.form = form;
    const document = documentFake(
      [other.card, expected.card],
      {
        "input[name='account']": account,
        "#account": null,
        "input[name='roleName']": role,
        "#roleName": null,
        "input[name='displayName']": display,
        "#displayName": null,
        "button[type='submit']": final,
      },
      [color],
    );

    const adapter = new SwitchRoleDomAdapter(document);
    expect(adapter.prepare(preparation)).toEqual({
      kind: "prepared",
      sourceIdentitySlotKey: sourceKey,
      displayFilled: true,
      colorFilled: true,
    });
    expect(other.radio.clicks).toBe(0);
    expect(expected.radio.clicks).toBe(1);
    expect(account.value).toBe("222222222222");
    expect(role.value).toBe("path/WorkingRole");
    expect(display.value).toBe("Production display");
    expect(display.events).toEqual(["input", "change"]);
    expect(color.clicks).toBe(1);
    expect(final.clicks).toBe(0);
    expect(adapter.isSubmissionTarget(form as unknown as EventTarget)).toBe(
      true,
    );
    expect(adapter.isSubmissionTarget(final as unknown as EventTarget)).toBe(
      false,
    );
    other.radio.checked = false;
    expect(adapter.verifySubmission(preparation)).toEqual({
      kind: "prepared",
      sourceIdentitySlotKey: sourceKey,
      displayFilled: true,
      colorFilled: true,
    });
    expected.radio.checked = false;
    other.radio.checked = true;
    expect(adapter.verifySubmission(preparation)).toMatchObject({
      kind: "manual_fallback",
      code: "SWITCH_ROLE_SOURCE_MISMATCH",
    });
  });

  it("keeps profile/display names separate from the actual IAM role", () => {
    const expected = card(sourceKey);
    const role = new ElementFake({ value: "path/WorkingRole" });
    const display = new ElementFake({ value: "" });
    const result = new SwitchRoleDomAdapter(
      documentFake([expected.card], {
        "input[name='account']": new ElementFake({
          value: "222222222222",
        }),
        "input[name='roleName']": role,
        "input[name='displayName']": display,
      }),
    ).prepare({ ...preparation, color: null });
    expect(result.kind).toBe("prepared");
    expect(role.value).toBe("path/WorkingRole");
    expect(role.value).not.toBe("working");
    expect(display.value).toBe("Production display");
  });

  it("does not select or fill anything before exact target verification", () => {
    const expected = card(sourceKey);
    const display = new ElementFake({ value: "unchanged" });
    const result = new SwitchRoleDomAdapter(
      documentFake([expected.card], {
        "input[name='account']": new ElementFake({
          value: "999999999999",
        }),
        "input[name='roleName']": new ElementFake({
          value: "path/WorkingRole",
        }),
        "input[name='displayName']": display,
      }),
    ).prepare({ ...preparation, color: null });
    expect(result).toEqual({
      kind: "manual_fallback",
      code: "TARGET_FIELDS_MISMATCH",
      field: "account",
    });
    expect(expected.radio.clicks).toBe(0);
    expect(display.value).toBe("unchanged");
  });

  it("fails closed for a missing, ambiguous, or inconsistent source card", () => {
    const mismatch = card(otherKey);
    const fields = {
      "input[name='account']": new ElementFake({ value: "222222222222" }),
      "input[name='roleName']": new ElementFake({
        value: "path/WorkingRole",
      }),
    };
    expect(
      new SwitchRoleDomAdapter(documentFake([mismatch.card], fields)).prepare({
        ...preparation,
        displayName: null,
        color: null,
      }),
    ).toMatchObject({
      kind: "manual_fallback",
      code: "SWITCH_ROLE_SOURCE_MISMATCH",
    });

    const first = card(sourceKey);
    const second = card(sourceKey);
    expect(
      new SwitchRoleDomAdapter(
        documentFake([first.card, second.card], fields),
      ).prepare({
        ...preparation,
        displayName: null,
        color: null,
      }),
    ).toMatchObject({
      kind: "manual_fallback",
      code: "SWITCH_ROLE_SOURCE_AMBIGUOUS",
    });

    const inconsistent = card(sourceKey);
    inconsistent.radio.value = "different";
    expect(
      new SwitchRoleDomAdapter(
        documentFake([inconsistent.card], fields),
      ).prepare({
        ...preparation,
        displayName: null,
        color: null,
      }),
    ).toMatchObject({
      kind: "manual_fallback",
      code: "SWITCH_ROLE_SOURCE_MISMATCH",
    });
  });

  it("rejects unsupported paths and absent optional form controls", () => {
    const expected = card(sourceKey);
    const fields = {
      "input[name='account']": new ElementFake({ value: "222222222222" }),
      "input[name='roleName']": new ElementFake({
        value: "path/WorkingRole",
      }),
    };
    expect(
      new SwitchRoleDomAdapter(
        documentFake(
          [expected.card],
          fields,
          [],
          "https://signin.aws.amazon.com/switchrole-lookalike",
        ),
      ).prepare(preparation),
    ).toMatchObject({
      kind: "manual_fallback",
      code: "SWITCH_ROLE_FORM_UNSUPPORTED",
    });
    expect(
      new SwitchRoleDomAdapter(documentFake([expected.card], fields)).prepare(
        preparation,
      ),
    ).toMatchObject({
      kind: "manual_fallback",
      code: "SWITCH_ROLE_FORM_UNSUPPORTED",
    });
  });

  it("falls back before any mutation when a configured color is unavailable", () => {
    const expected = card(sourceKey);
    const display = new ElementFake({ value: "unchanged" });
    const result = new SwitchRoleDomAdapter(
      documentFake(
        [expected.card],
        {
          "input[name='account']": new ElementFake({
            value: "222222222222",
          }),
          "input[name='roleName']": new ElementFake({
            value: "path/WorkingRole",
          }),
          "input[name='displayName']": display,
        },
        [],
      ),
    ).prepare(preparation);
    expect(result).toEqual({
      kind: "manual_fallback",
      code: "SWITCH_ROLE_FORM_UNSUPPORTED",
      field: "color",
    });
    expect(expected.radio.clicks).toBe(0);
    expect(display.value).toBe("unchanged");
  });
});

describe("Phase 3 sign-in content and manifest boundary", () => {
  it("does not register on a lookalike Switch Role page", () => {
    let listeners = 0;
    vi.stubGlobal("chrome", {
      runtime: {
        onMessage: {
          addListener: () => listeners++,
        },
      },
    });
    startSwitchRoleContent({
      location: {
        href: "https://signin.aws.amazon.com/switchrole-lookalike",
      },
    } as unknown as Document);
    expect(listeners).toBe(0);
  });

  it("adds only the public sign-in boundary and no later-phase authority", () => {
    const manifest = JSON.parse(
      readFileSync("public/manifest.json", "utf8"),
    ) as {
      permissions: string[];
      host_permissions: string[];
      content_scripts: Array<{ matches: string[]; js: string[] }>;
    };
    expect(manifest.permissions).toEqual([
      "storage",
      "tabs",
      "alarms",
      "offscreen",
      "tabGroups",
      // Injecting the content script into Console tabs that were already open
      // when this extension started — a declared script never reaches them,
      // and until it does nothing can observe the session they hold. It does
      // NOT widen reach: injection is confined to `host_permissions` below.
      "scripting",
      "idle",
      // Redirects the Identity Center authorization-code callback to the
      // extension's own page. Carries host access only for granted hosts.
      "declarativeNetRequestWithHostAccess",
    ]);
    expect(manifest.host_permissions).toContain(
      "https://*.signin.aws.amazon.com/*",
    );
    expect(manifest.host_permissions.join(" ")).not.toMatch(
      /s3|oidc|portal|127\.0\.0\.1/,
    );
    expect(manifest.permissions).toContain("alarms");
    expect(JSON.stringify(manifest)).not.toContain("/sessions/");
    expect(manifest.content_scripts).toContainEqual(
      expect.objectContaining({
        matches: ["https://signin.aws.amazon.com/switchrole*"],
        js: ["switch-role-content-script.js"],
      }),
    );
    const content = readFileSync(
      "src/content/signin/switch-role-content-script.ts",
      "utf8",
    );
    expect(content).toContain("arw-switch-role-guidance");
    const withCopy = contentWithEnglishCopy(
      "src/content/signin/switch-role-content-script.ts",
    );
    expect(withCopy).toContain(
      "Check the details on the AWS page, then submit",
    );
    expect(content).toContain("manual-fallback");
    expect(content).toContain('"submit"');
    expect(content).toContain("isSubmissionTarget");
    expect(content).toContain("activePreparation = null");
    expect(content).not.toContain("preventDefault");
    expect(content).not.toContain(".click(");
  });
});
