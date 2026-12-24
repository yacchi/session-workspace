import { CHOOSER_PLACEHOLDER_HINT } from "../domain/dead-end";

export const SOLE_SESSION_CHOOSER_ALLOW_RULE_ID = 2;
export const SOLE_SESSION_CHOOSER_HINT_RULE_ID = 3;
const SOLE_SESSION_CHOOSER_RULE_IDS = [
  SOLE_SESSION_CHOOSER_ALLOW_RULE_ID,
  SOLE_SESSION_CHOOSER_HINT_RULE_ID,
];

const SELECTOR_URL =
  "^https://[a-z0-9-]+\\.signin\\.aws\\.amazon\\.com/sessions/selector\\?";

export const soleSessionChooserRules =
  (): chrome.declarativeNetRequest.Rule[] => [
    {
      id: SOLE_SESSION_CHOOSER_ALLOW_RULE_ID,
      priority: 2,
      action: { type: "allow" },
      condition: {
        regexFilter: `${SELECTOR_URL}(.*&)?login_hint=`,
        isUrlFilterCaseSensitive: true,
        resourceTypes: ["main_frame"],
      },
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
      condition: {
        regexFilter: SELECTOR_URL,
        isUrlFilterCaseSensitive: true,
        resourceTypes: ["main_frame"],
      },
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
