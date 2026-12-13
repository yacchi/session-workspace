import { describe, expect, it } from "vitest";

import { startDirectSwitch } from "../src/application/direct-switch-controller";
import { type PopupLocale } from "../src/application/popup-localization";
import { ELEVATION_PROTOCOL_VERSION } from "../src/shared/messages";

const SENTENCES: Record<PopupLocale, string> = {
  ja: "AWS のプロジェクトの一覧を読めませんでした。AWS にサインインしてから押してください。",
  en: "The list of your AWS projects could not be read. Sign in to AWS, then press it again.",
};

describe("the popup names an unreadable project list", () => {
  for (const locale of ["ja", "en"] as const) {
    it(`shows the literal ${locale} sentence with the code and alerts once on one line`, async () => {
      const statuses: Array<{ text: string; alert: boolean }> = [];
      await startDirectSwitch("org-alpha-admin", {
        locale,
        send: async () => ({
          protocolVersion: ELEVATION_PROTOCOL_VERSION,
          requestId: "r",
          ok: false,
          code: "PROJECT_ENTRY_UNAVAILABLE",
          transition: null,
        }),
        setStatus: (text, alert) => statuses.push({ text, alert }),
      });

      const last = statuses.at(-1);
      expect(last?.text).toBe(
        `${SENTENCES[locale]} (PROJECT_ENTRY_UNAVAILABLE)`,
      );
      expect(last?.alert).toBe(true);
      expect(last?.text.includes("\n")).toBe(false);
      expect(statuses.filter((entry) => entry.alert)).toHaveLength(1);
    });
  }
});
