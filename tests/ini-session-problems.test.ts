import { describe, expect, it, vi } from "vitest";

import {
  describeIniS3Problems,
  describeIniSessionProblems,
} from "../src/application/ini-session-problems";
import { createManualProviderRefresh } from "../src/application/manual-provider-refresh";
import { providerCopy } from "../src/application/provider-ui";
import { parseIni } from "../src/domain/ini";
import type {
  ProviderEntry,
  ProviderIntegrationSettings,
} from "../src/domain/provider-integration";

const copy = providerCopy("en");

const parse = (text: string) => parseIni(text, "tolerant");

const sessionIni = (...lines: string[]): string =>
  [
    "[sso-session corp]",
    "sso_start_url = https://example.awsapps.com/start",
    "sso_region = us-east-1",
    ...lines,
    "",
    "[profile reader]",
    "sso_session = corp",
    "sso_account_id = 210987654321",
    "sso_role_name = ExampleReader",
  ].join("\n");

const emptySettings = (): ProviderIntegrationSettings => ({
  schemaVersion: 2,
  providers: [],
});

const harness = () => {
  const setStatus = vi.fn();
  const save = vi.fn(
    async (
      providers: ProviderEntry[],
    ): Promise<ProviderIntegrationSettings | null> => ({
      schemaVersion: 2,
      providers,
    }),
  );
  const adopt = vi.fn();
  const refresh = createManualProviderRefresh({
    settings: () => emptySettings(),
    copy: () => copy,
    setStatus,
    save,
    adopt,
    derivesProject: async () => true,
  });
  return { refresh, setStatus };
};

describe("describeIniS3Problems", () => {
  it("describes S3 problems joined by one space and empty for none", () => {
    expect(
      describeIniS3Problems(copy, [
        { sessionName: "a", problem: "url-invalid" },
        { sessionName: "b", problem: "profile-retired" },
      ]),
    ).toBe(
      [
        copy.iniS3Problem("a", copy.iniS3ProblemNames["url-invalid"]),
        copy.iniS3Problem("b", copy.iniS3ProblemNames["profile-retired"]),
      ].join(" "),
    );
    expect(describeIniS3Problems(copy, [])).toBe("");
  });
});

describe("describeIniSessionProblems", () => {
  it("is empty when there are no problems", () => {
    expect(describeIniSessionProblems(copy, [])).toBe("");
  });

  it("names the 16-tag limit for an overflowing sws_tags", () => {
    expect(
      describeIniSessionProblems(copy, [
        { sessionName: "corp", problem: "tags-overflow" },
      ]),
    ).toBe(
      "[sso-session corp]: sws_tags has more than 16 tags. The rest are ignored.",
    );
  });

  it("puts the S3 sentence first, then the sws_sources sentence", () => {
    const s3 = { sessionName: "corp", problem: "url-invalid" } as const;
    const sources = { sessionName: "corp", problem: "sources-empty" } as const;
    expect(describeIniSessionProblems(copy, [s3, sources])).toBe(
      [
        describeIniS3Problems(copy, [s3]),
        "[sso-session corp]: sws_sources is empty. sws_sources is not used until this is fixed.",
      ].join(" "),
    );
  });

  it("keeps the S3 sentence as it was", () => {
    expect(
      describeIniSessionProblems(copy, [
        { sessionName: "corp", problem: "url-invalid" },
      ]),
    ).toBe(
      "[sso-session corp]: sws_s3_url is not an S3 URL (s3://bucket/key). Its provider does not read S3 until this is fixed.",
    );
  });

  it("names an unknown sws_sources value", () => {
    expect(
      describeIniSessionProblems(copy, [
        { sessionName: "corp", problem: "sources-unknown", token: "gcs" },
      ]),
    ).toContain("sws_sources has gcs, which is not identity-center or s3.");
  });

  it("names an invalid sws_tags tag", () => {
    expect(
      describeIniSessionProblems(copy, [
        { sessionName: "corp", problem: "tags-invalid", token: "Bad Tag" },
      ]),
    ).toContain("sws_tags has Bad Tag, which is not a tag");
  });
});

describe("manual provider refresh reports sws_sources and sws_tags problems", () => {
  it("reports sws_sources = s3 without an sws_s3_url", async () => {
    const h = harness();
    await h.refresh(parse(sessionIni("sws_sources = s3")));
    expect(h.setStatus.mock.calls).toEqual([
      [
        "[sso-session corp]: sws_sources has s3, but there is no sws_s3_url. sws_sources is not used until this is fixed.",
        true,
      ],
    ]);
  });

  it("reports an unknown sws_sources value", async () => {
    const h = harness();
    await h.refresh(parse(sessionIni("sws_sources = gcs")));
    expect(h.setStatus).toHaveBeenCalledWith(
      expect.stringContaining("sws_sources has gcs"),
      true,
    );
  });

  it("reports more than 16 sws_tags", async () => {
    const h = harness();
    const tags = Array.from({ length: 17 }, (_, i) => `t${i + 1}`).join(",");
    await h.refresh(parse(sessionIni(`sws_tags = ${tags}`)));
    expect(h.setStatus).toHaveBeenCalledWith(
      expect.stringContaining("more than 16 tags"),
      true,
    );
  });

  it("reports an invalid sws_tags value", async () => {
    const h = harness();
    await h.refresh(parse(sessionIni("sws_tags = Bad Tag")));
    expect(h.setStatus).toHaveBeenCalledWith(
      expect.stringMatching(/sws_tags has .* is not a tag/),
      true,
    );
  });

  it("clears the status once the sws_sources and sws_tags are fixed", async () => {
    const h = harness();
    await h.refresh(parse(sessionIni("sws_sources = gcs")));
    await h.refresh(
      parse(sessionIni("sws_sources = identity-center", "sws_tags = prod")),
    );
    const cleared = h.setStatus.mock.calls.filter(([text]) => text === "");
    expect(cleared).toHaveLength(1);
    expect(h.setStatus.mock.calls.at(-1)?.[1]).not.toBe(true);
  });

  it("shows the S3 sentence before the sws_sources sentence in one status", async () => {
    const h = harness();
    await h.refresh(
      parse(sessionIni("sws_s3_url = not-an-s3-address", "sws_sources = gcs")),
    );
    expect(h.setStatus).toHaveBeenCalledTimes(1);
    const [text, alert] = h.setStatus.mock.calls[0] ?? [];
    expect(alert).toBe(true);
    expect(text.indexOf("sws_s3_url")).toBeLessThan(
      text.indexOf("sws_sources has gcs"),
    );
    expect(text).toContain(" sws_sources has gcs");
  });
});
