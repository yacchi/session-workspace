import { describe, expect, it } from "vitest";

import { guideUrl } from "../src/application/guide-link";

describe("the user guide link", () => {
  it("leaves the default language without a prefix", () => {
    expect(guideUrl("en", "settings#sync")).toBe(
      "https://yacchi.github.io/session-workspace/settings.html#sync",
    );
  });

  it("puts another language under its own directory", () => {
    expect(guideUrl("ja", "providers#identity-center")).toBe(
      "https://yacchi.github.io/session-workspace/ja/providers.html#identity-center",
    );
    expect(guideUrl("zh-CN", "ai#what-is-sent")).toBe(
      "https://yacchi.github.io/session-workspace/zh-CN/ai.html#what-is-sent",
    );
    expect(guideUrl("pt-BR", "customize#tag-rules")).toBe(
      "https://yacchi.github.io/session-workspace/pt-BR/customize.html#tag-rules",
    );
  });

  it("adds no fragment to a page without an anchor", () => {
    expect(guideUrl("ko", "privacy")).toBe(
      "https://yacchi.github.io/session-workspace/ko/privacy.html",
    );
  });
});
