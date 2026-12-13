import { describe, expect, it } from "vitest";

import { startDirectSwitch } from "../src/application/direct-switch-controller";
import { type PopupLocale } from "../src/application/popup-localization";
import { ELEVATION_PROTOCOL_VERSION } from "../src/shared/messages";

const SENTENCES: Record<PopupLocale, string> = {
  ja: "この Profile の sso-session に接続（Provider）がありません。設定ページの Provider で追加してください。",
  en: "This profile's sso-session has no connection (Provider). Add one under Providers in the settings page.",
};

describe("the popup names a missing connection", () => {
  for (const locale of ["ja", "en"] as const) {
    it(`shows the literal ${locale} sentence with the code and alerts once on one line`, async () => {
      const statuses: Array<{ text: string; alert: boolean }> = [];
      await startDirectSwitch("org-alpha-admin", {
        locale,
        send: async () => ({
          protocolVersion: ELEVATION_PROTOCOL_VERSION,
          requestId: "r",
          ok: false,
          code: "SESSION_ISSUE_NO_CONNECTION",
          transition: null,
        }),
        setStatus: (text, alert) => statuses.push({ text, alert }),
      });

      const last = statuses.at(-1);
      expect(last?.text).toBe(
        `${SENTENCES[locale]} (SESSION_ISSUE_NO_CONNECTION)`,
      );
      expect(last?.alert).toBe(true);
      expect(last?.text.includes("\n")).toBe(false);
      expect(statuses.filter((entry) => entry.alert)).toHaveLength(1);
    });
  }
});
