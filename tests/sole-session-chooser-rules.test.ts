import { describe, expect, it, vi } from "vitest";

import { CHOOSER_PLACEHOLDER_HINT } from "../src/domain/dead-end";
import {
  ACCOUNT_SIGN_IN_ALLOW_RULE_ID,
  ACCOUNT_SIGN_IN_RULE_ID,
  ACCOUNT_SIGN_IN_WITH_QUERY_RULE_ID,
  SOLE_SESSION_CHOOSER_ALLOW_RULE_ID,
  SOLE_SESSION_CHOOSER_HINT_RULE_ID,
  SoleSessionChooserRules,
  soleSessionChooserRules,
} from "../src/infrastructure/sole-session-chooser-rules";
import { IDENTITY_CENTER_REDIRECT_RULE_ID } from "../src/infrastructure/identity-center-redirect-capture";

const HOST = "https://ap-northeast-1.signin.aws.amazon.com";
const REDIRECT = encodeURIComponent(
  "https://ap-northeast-1.console.aws.amazon.com/cloudwatch/home?region=ap-northeast-1#alarmsV2",
);
const HINT = "210987654321";

const [allow, hint, signInAllow, ...signInRules] = soleSessionChooserRules();
const patternOf = (rule: chrome.declarativeNetRequest.Rule | undefined) => {
  const { regexFilter, urlFilter } = rule?.condition ?? {};
  if (regexFilter !== undefined) return new RegExp(regexFilter);
  const body = (urlFilter ?? "")
    .replace(/^\|\|/, "")
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^https://([a-z0-9-]+\\.)*${body}`);
};
const allowPattern = patternOf(allow);
const hintPattern = patternOf(hint);

describe("the chooser rules' address patterns", () => {
  it("allows a selector whose login_hint is first, in the middle, or last", () => {
    for (const url of [
      `${HOST}/sessions/selector?login_hint=${HINT}&redirect_uri=${REDIRECT}`,
      `${HOST}/sessions/selector?redirect_uri=${REDIRECT}&login_hint=${HINT}`,
      `${HOST}/sessions/selector?a=1&login_hint=${HINT}&b=2`,
      `https://signin.aws.amazon.com/sessions/selector?login_hint=${HINT}&redirect_uri=${REDIRECT}`,
      `${HOST}/sessions/selector?login_hint=${CHOOSER_PLACEHOLDER_HINT}&redirect_uri=${REDIRECT}`,
    ])
      expect(allowPattern.test(url), url).toBe(true);
  });

  it("does not allow a selector with no login_hint", () => {
    expect(
      allowPattern.test(`${HOST}/sessions/selector?redirect_uri=${REDIRECT}`),
    ).toBe(false);
  });

  it("does not count a login_hint that is only encoded inside redirect_uri", () => {
    const inner = encodeURIComponent(
      `https://ap-northeast-1.console.aws.amazon.com/home?login_hint=${HINT}`,
    );
    const nested = encodeURIComponent(
      `https://ap-northeast-1.console.aws.amazon.com/home?x=1&login_hint=${HINT}`,
    );
    for (const url of [
      `${HOST}/sessions/selector?redirect_uri=${inner}`,
      `${HOST}/sessions/selector?redirect_uri=${nested}`,
      `${HOST}/sessions/selector?redirect_uri=${REDIRECT}&xlogin_hint=${HINT}`,
    ]) {
      expect(allowPattern.test(url), url).toBe(false);
      expect(hintPattern.test(url), url).toBe(true);
    }
  });

  it("sends every chooser selector to the hint rule, whatever it already carries", () => {
    for (const url of [
      `${HOST}/sessions/selector?redirect_uri=${REDIRECT}`,
      `${HOST}/sessions/selector?login_hint=${HINT}&redirect_uri=${REDIRECT}`,
    ])
      expect(hintPattern.test(url), url).toBe(true);
  });

  it("leaves other sign-in pages and other hosts alone", () => {
    for (const url of [
      `${HOST}/oauth?redirect_uri=${REDIRECT}`,
      `https://ap-northeast-1.signin.aws.amazon.com.example.test/sessions/selector?redirect_uri=${REDIRECT}`,
    ]) {
      expect(hintPattern.test(url), url).toBe(false);
      expect(allowPattern.test(url), url).toBe(false);
    }
  });

  it("adds the hint only when the sign-in returns to the Console", () => {
    const returning = (destination: string) =>
      `${HOST}/sessions/selector?client_id=x&redirect_uri=${encodeURIComponent(destination)}&scope=openid`;
    for (const destination of [
      "https://console.aws.amazon.com/console/home",
      "https://resource-explorer.console.aws.amazon.com/resource-explorer/home?a=b",
    ])
      expect(hintPattern.test(returning(destination)), destination).toBe(true);
    for (const destination of [
      "https://other.aws.amazon.com/start",
      "https://console.aws.amazon.com.example.test/home",
    ])
      expect(hintPattern.test(returning(destination)), destination).toBe(false);
  });

  it("adds the placeholder hint, and only the hint, to the selector", () => {
    expect(hint).toMatchObject({
      id: SOLE_SESSION_CHOOSER_HINT_RULE_ID,
      priority: 1,
      action: {
        type: "redirect",
        redirect: {
          transform: {
            queryTransform: {
              addOrReplaceParams: [
                { key: "login_hint", value: CHOOSER_PLACEHOLDER_HINT },
              ],
            },
          },
        },
      },
      condition: { resourceTypes: ["main_frame"] },
    });
    expect(allow).toMatchObject({
      id: SOLE_SESSION_CHOOSER_ALLOW_RULE_ID,
      priority: 2,
      action: { type: "allow" },
      condition: { resourceTypes: ["main_frame"] },
    });
  });
});

describe("the account sign-in address", () => {
  const SIGN_IN = `https://${HINT}.signin.aws.amazon.com/console`;
  const rewrite = (url: string): string => {
    if (patternOf(signInAllow).test(url)) return url;
    for (const rule of signInRules) {
      const pattern = patternOf(rule);
      if (!pattern.test(url)) continue;
      return url.replace(
        pattern,
        (rule.action.redirect?.regexSubstitution ?? "").replace(
          /\\(\d)/g,
          "$$$1",
        ),
      );
    }
    return url;
  };

  it("carries the account, keeping the path and the query", () => {
    for (const [from, to] of [
      [SIGN_IN, `${SIGN_IN}?login_hint=${HINT}`],
      [`${SIGN_IN}/`, `${SIGN_IN}/?login_hint=${HINT}`],
      [`${SIGN_IN}/ec2`, `${SIGN_IN}/ec2?login_hint=${HINT}`],
      [`${SIGN_IN}#a`, `${SIGN_IN}?login_hint=${HINT}#a`],
      [`${SIGN_IN}/ec2#a?b`, `${SIGN_IN}/ec2?login_hint=${HINT}#a?b`],
      [
        `${SIGN_IN}/ec2?region=eu-west-1#a`,
        `${SIGN_IN}/ec2?login_hint=${HINT}&region=eu-west-1#a`,
      ],
      [
        `${SIGN_IN}/ec2?region=eu-west-1&a=b`,
        `${SIGN_IN}/ec2?login_hint=${HINT}&region=eu-west-1&a=b`,
      ],
    ] as const) {
      expect(rewrite(from)).toBe(to);
      expect(rewrite(to), "a rewritten address is final").toBe(to);
    }
  });

  it("leaves aliases, other pages and an existing hint alone", () => {
    for (const url of [
      "https://my-alias.signin.aws.amazon.com/console",
      `https://${HINT}.signin.aws.amazon.com/oauth?a=b`,
      `https://${HINT}.signin.aws.amazon.com/consoles`,
      `${SIGN_IN}?a=b&login_hint=210987654321-abcd1234`,
    ])
      expect(rewrite(url)).toBe(url);
  });
});

type Update = chrome.declarativeNetRequest.UpdateRuleOptions;

const fakeRules = (behaviour?: (update: Update) => Promise<void>) => {
  const updates: Update[] = [];
  return {
    updates,
    rules: {
      updateDynamicRules: vi.fn(async (update: Update) => {
        updates.push(update);
        await behaviour?.(update);
      }),
    },
  };
};

const ENABLED_UPDATE_IDS = [
  SOLE_SESSION_CHOOSER_ALLOW_RULE_ID,
  SOLE_SESSION_CHOOSER_HINT_RULE_ID,
  ACCOUNT_SIGN_IN_ALLOW_RULE_ID,
  ACCOUNT_SIGN_IN_RULE_ID,
  ACCOUNT_SIGN_IN_WITH_QUERY_RULE_ID,
];

const touchesRuleOne = (update: Update): boolean =>
  [
    ...(update.removeRuleIds ?? []),
    ...(update.addRules ?? []).map((rule) => rule.id),
  ].includes(IDENTITY_CENTER_REDIRECT_RULE_ID);

describe("reconciling the chooser rules", () => {
  it("adds every rule, replacing any earlier copies, when the setting is on", async () => {
    const { updates, rules } = fakeRules();
    const reconciler = new SoleSessionChooserRules(
      async () => true,
      rules,
      () => undefined,
    );

    await reconciler.reconcile();

    expect(updates).toEqual([
      {
        removeRuleIds: ENABLED_UPDATE_IDS,
        addRules: soleSessionChooserRules(),
      },
    ]);
  });

  it("only removes the rules when the setting is off", async () => {
    const { updates, rules } = fakeRules();
    const reconciler = new SoleSessionChooserRules(
      async () => false,
      rules,
      () => undefined,
    );

    await reconciler.reconcile();

    expect(updates).toEqual([{ removeRuleIds: ENABLED_UPDATE_IDS }]);
  });

  it("follows a change of the setting, and never touches the redirect rule", async () => {
    const { updates, rules } = fakeRules();
    let on = true;
    const reconciler = new SoleSessionChooserRules(
      async () => on,
      rules,
      () => undefined,
    );

    await reconciler.reconcile();
    on = false;
    await reconciler.reconcile();
    on = true;
    await reconciler.reconcile();

    expect(updates.map((update) => update.addRules === undefined)).toEqual([
      false,
      true,
      false,
    ]);
    expect(updates.some(touchesRuleOne)).toBe(false);
  });

  it("ends in the state of the newest setting when reconciles overlap", async () => {
    let on = true;
    let inFlight = 0;
    let deepest = 0;
    const { updates, rules } = fakeRules(async (update) => {
      inFlight += 1;
      deepest = Math.max(deepest, inFlight);
      if (update.addRules !== undefined) on = false;
      await new Promise((done) => setTimeout(done, 5));
      inFlight -= 1;
    });
    const reconciler = new SoleSessionChooserRules(
      async () => on,
      rules,
      () => undefined,
    );

    await Promise.all([reconciler.reconcile(), reconciler.reconcile()]);

    expect(updates.map((update) => update.addRules === undefined)).toEqual([
      false,
      true,
    ]);
    expect(updates.at(-1)).toEqual({ removeRuleIds: ENABLED_UPDATE_IDS });
    expect(deepest).toBe(1);
  });

  it("reports a failed update and still applies the next reconcile", async () => {
    let fail = true;
    const { updates, rules } = fakeRules(async () => {
      if (fail) throw new Error("declarativeNetRequest refused");
    });
    const onFailure = vi.fn();
    const reconciler = new SoleSessionChooserRules(
      async () => true,
      rules,
      onFailure,
    );

    await expect(reconciler.reconcile()).resolves.toBeUndefined();
    fail = false;
    await reconciler.reconcile();

    expect(onFailure).toHaveBeenCalledTimes(1);
    expect(updates).toHaveLength(2);
    expect(updates.some(touchesRuleOne)).toBe(false);
  });

  it("reports a failed read of the setting and still applies the next reconcile", async () => {
    let fail = true;
    const { updates, rules } = fakeRules();
    const onFailure = vi.fn();
    const reconciler = new SoleSessionChooserRules(
      async () => {
        if (fail) throw new Error("storage unavailable");
        return true;
      },
      rules,
      onFailure,
    );

    await expect(reconciler.reconcile()).resolves.toBeUndefined();
    fail = false;
    await reconciler.reconcile();

    expect(onFailure).toHaveBeenCalledTimes(1);
    expect(updates).toHaveLength(1);
  });
});
