import { CHOOSER_PLACEHOLDER_HINT } from "../domain/dead-end";

export const SOLE_SESSION_CHOOSER_ALLOW_RULE_ID = 2;
export const SOLE_SESSION_CHOOSER_HINT_RULE_ID = 3;
export const ACCOUNT_SIGN_IN_ALLOW_RULE_ID = 4;
export const ACCOUNT_SIGN_IN_RULE_ID = 5;
export const ACCOUNT_SIGN_IN_WITH_QUERY_RULE_ID = 6;
const SOLE_SESSION_CHOOSER_RULE_IDS = [
  SOLE_SESSION_CHOOSER_ALLOW_RULE_ID,
  SOLE_SESSION_CHOOSER_HINT_RULE_ID,
  ACCOUNT_SIGN_IN_ALLOW_RULE_ID,
  ACCOUNT_SIGN_IN_RULE_ID,
  ACCOUNT_SIGN_IN_WITH_QUERY_RULE_ID,
];

const ACCOUNT_SIGN_IN =
  "^https://([0-9]{12})\\.signin\\.aws\\.amazon\\.com/console(/[^?#]*)?";
const HINTED_SIGN_IN =
  "https://\\1.signin.aws.amazon.com/console\\2?login_hint=\\1";

const pageLoad = (
  match: { regexFilter: string } | { urlFilter: string },
): chrome.declarativeNetRequest.RuleCondition => ({
  ...match,
  isUrlFilterCaseSensitive: true,
  resourceTypes: ["main_frame"],
  requestMethods: ["get"],
});

export const soleSessionChooserRules =
  (): chrome.declarativeNetRequest.Rule[] => [
    {
      id: SOLE_SESSION_CHOOSER_ALLOW_RULE_ID,
      priority: 2,
      action: { type: "allow" },
      condition: pageLoad({
        regexFilter:
          "^https://([a-z0-9-]+\\.)?signin\\.aws\\.amazon\\.com/sessions/selector\\?(.*&)?login_hint=",
      }),
    },
    {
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
      condition: pageLoad({
        urlFilter:
          "||signin.aws.amazon.com/sessions/selector?*redirect_uri=https%3A%2F%2F*console.aws.amazon.com%2F",
      }),
    },
    {
      id: ACCOUNT_SIGN_IN_ALLOW_RULE_ID,
      priority: 2,
      action: { type: "allow" },
      condition: pageLoad({
        regexFilter: `${ACCOUNT_SIGN_IN}\\?(.*&)?login_hint=`,
      }),
    },
    {
      id: ACCOUNT_SIGN_IN_RULE_ID,
      priority: 1,
      action: {
        type: "redirect",
        redirect: { regexSubstitution: `${HINTED_SIGN_IN}\\3` },
      },
      condition: pageLoad({ regexFilter: `${ACCOUNT_SIGN_IN}(#.*)?$` }),
    },
    {
      id: ACCOUNT_SIGN_IN_WITH_QUERY_RULE_ID,
      priority: 1,
      action: {
        type: "redirect",
        redirect: { regexSubstitution: `${HINTED_SIGN_IN}&\\3` },
      },
      condition: pageLoad({ regexFilter: `${ACCOUNT_SIGN_IN}\\?(.*)$` }),
    },
  ];

export interface SoleSessionChooserRuleUpdater {
  updateDynamicRules(
    options: chrome.declarativeNetRequest.UpdateRuleOptions,
  ): Promise<void>;
}

export class SoleSessionChooserRules {
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly enabled: () => Promise<boolean>,
    private readonly rules: SoleSessionChooserRuleUpdater,
    private readonly onFailure: (error: unknown) => void,
  ) {}

  reconcile(): Promise<void> {
    this.queue = this.queue.then(() => this.apply()).catch(() => undefined);
    return this.queue;
  }

  private async apply(): Promise<void> {
    try {
      const on = await this.enabled();
      await this.rules.updateDynamicRules(
        on
          ? {
              removeRuleIds: SOLE_SESSION_CHOOSER_RULE_IDS,
              addRules: soleSessionChooserRules(),
            }
          : { removeRuleIds: SOLE_SESSION_CHOOSER_RULE_IDS },
      );
    } catch (error) {
      this.onFailure(error);
    }
  }
}
