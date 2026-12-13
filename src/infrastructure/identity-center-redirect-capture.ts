import {
  IDENTITY_CENTER_CALLBACK_PAGE,
  IDENTITY_CENTER_REDIRECT_PERMISSION_ORIGIN,
  IDENTITY_CENTER_REDIRECT_URI,
} from "../domain/identity-center-authorization";

export const IDENTITY_CENTER_REDIRECT_RULE_ID = 1;

export interface IdentityCenterRedirectRule {
  id: number;
  priority: number;
  condition: {
    regexFilter: string;
    isUrlFilterCaseSensitive: true;
    resourceTypes: ["main_frame"];
  };
  action: { type: "redirect"; redirect: { regexSubstitution: string } };
}

const escapeRegExp = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const identityCenterRedirectRule = (
  callbackPageUrl: string,
): IdentityCenterRedirectRule => ({
  id: IDENTITY_CENTER_REDIRECT_RULE_ID,
  priority: 1,
  condition: {
    regexFilter: `^${escapeRegExp(IDENTITY_CENTER_REDIRECT_URI)}(\\?.*)?$`,
    isUrlFilterCaseSensitive: true,
    resourceTypes: ["main_frame"],
  },
  action: {
    type: "redirect",
    redirect: { regexSubstitution: `${callbackPageUrl}\\1` },
  },
});

export interface IdentityCenterRedirectCapture {
  ensure(): Promise<boolean>;
}

export class ChromeIdentityCenterRedirectCapture
  implements IdentityCenterRedirectCapture
{
  async ensure(): Promise<boolean> {
    try {
      if (
        !(await chrome.permissions.contains({
          origins: [IDENTITY_CENTER_REDIRECT_PERMISSION_ORIGIN],
        }))
      ) {
        return false;
      }
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: [IDENTITY_CENTER_REDIRECT_RULE_ID],
        addRules: [
          identityCenterRedirectRule(
            chrome.runtime.getURL(IDENTITY_CENTER_CALLBACK_PAGE),
          ) as chrome.declarativeNetRequest.Rule,
        ],
      });
      return true;
    } catch {
      return false;
    }
  }
}
