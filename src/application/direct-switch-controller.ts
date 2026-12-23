import type { Locale } from "../domain/locale";
import type { IdentitySlotKey } from "../domain/session";
import type { ElevationResponse } from "../shared/messages";
import { popupCopy } from "./popup-localization";
import { boundedText } from "./provider-ui";

export interface DirectSwitchDeps {
  locale: Locale;
  send: (
    targetProfileName: string,
    replaceSlotKey?: IdentitySlotKey,
  ) => Promise<ElevationResponse>;
  setStatus: (text: string, alert: boolean) => void;
  recordUse?: (targetProfileName: string) => void;
}

export const startDirectSwitch = async (
  targetProfileName: string,
  deps: DirectSwitchDeps,
  replaceSlotKey?: IdentitySlotKey,
): Promise<void> => {
  const copy = popupCopy(deps.locale);
  const name = boundedText(targetProfileName, 120);
  const refuse = (message: string): void => {
    deps.setStatus(message, true);
  };
  let response: ElevationResponse;
  try {
    response = await deps.send(targetProfileName, replaceSlotKey);
  } catch {
    refuse(copy.nativeFormFailure);
    return;
  }
  if (
    !response.ok &&
    response.code === "IDENTITY_CENTER_AUTHORIZATION_STARTED"
  ) {
    deps.setStatus(copy.identityCenterAuthorizationStarted(name), false);
    return;
  }
  if (!response.ok) {
    const named: Partial<Record<typeof response.code, string>> = {
      CONSOLE_TAB_UNAVAILABLE: copy.noConsoleTab,
      CONSOLE_SOURCE_SESSION_UNAVAILABLE: copy.noSourceSession,
      SOURCE_IDENTITY_UNAVAILABLE: copy.identityCenterUnavailable,
      SESSION_ISSUE_NO_CONNECTION: copy.noConnection,
      PROJECT_ENTRY_UNAVAILABLE: copy.projectListUnreadable,
      CONSOLE_SWITCH_SESSION_LIMIT_REACHED: copy.sessionLimitReached,
      CONSOLE_SWITCH_UNAUTHORIZED: copy.switchUnauthorized,
      CONSOLE_SWITCH_ENDPOINT_UNANSWERED: copy.endpointUnanswered,
      MULTI_SESSION_DISABLED: copy.multiSessionRequired,
    };
    const sentence = named[response.code];
    refuse(
      sentence
        ? `${sentence} (${response.code})`
        : copy.nativeFallback(response.code),
    );
    return;
  }
  if (!response.transition) {
    refuse(copy.nativeFallback(copy.unknown));
    return;
  }
  if (response.transition.state === "manual_fallback") {
    refuse(copy.manualSwitchRole);
    return;
  }
  deps.recordUse?.(targetProfileName);
  deps.setStatus(
    response.transition.openedConsoleTab
      ? copy.switchSubmittedInNewTab
      : copy.switchSubmitted,
    false,
  );
};

export interface DirectSwitchRunner {
  run(
    targetProfileName: string,
    replaceSlotKey?: IdentitySlotKey,
  ): Promise<void>;
}

export const createDirectSwitchRunner = (
  deps: DirectSwitchDeps,
): DirectSwitchRunner => {
  let inFlight: string | null = null;
  return {
    async run(
      targetProfileName: string,
      replaceSlotKey?: IdentitySlotKey,
    ): Promise<void> {
      const copy = popupCopy(deps.locale);
      if (inFlight !== null) {
        deps.setStatus(
          copy.switchAlreadyStarting(boundedText(inFlight, 120)),
          true,
        );
        return;
      }
      inFlight = targetProfileName;
      deps.setStatus(
        copy.openingProfile(boundedText(targetProfileName, 120)),
        false,
      );
      try {
        await startDirectSwitch(targetProfileName, deps, replaceSlotKey);
      } finally {
        inFlight = null;
      }
    },
  };
};
