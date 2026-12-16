import { describe, expect, it } from "vitest";

import { readSourceProfiles } from "../src/domain/script";
import { executeScriptRequest } from "../src/sandbox/script-runtime";
import { profilesFromSources } from "../src/sandbox/script-stages";

const nonce = "provider-tags-test-nonce-0001";

const ini = (text: string, tags?: string[]) => ({
  providerId: "manual",
  providerName: "manual",
  revision: "r1",
  kind: "manual" as const,
  text,
  profiles: readSourceProfiles(text).profiles,
  ...(tags ? { tags } : {}),
});

const identityCenter = (tags?: string[]) => ({
  providerId: "ic",
  providerName: "ic",
  revision: "r1",
  kind: "identity-center" as const,
  identity: {
    startUrl: "https://example.awsapps.com/start",
    region: "us-east-1",
  },
  assignments: [
    {
      accountId: "210987654321",
      accountName: "Sample",
      emailAddress: "",
      roles: ["ReadOnly"],
    },
  ],
  ...(tags ? { tags } : {}),
});

const projectSource = (tags?: string[]) => ({
  providerId: "projects",
  providerName: "AWS projects",
  revision: "r1",
  kind: "project" as const,
  projects: [
    {
      accountId: "210987654321",
      accountName: "Sample Project",
      roleArn: "arn:aws:iam::210987654321:role/managed/AccountFullAccessRole",
      idcInstanceArn: "arn:aws:sso:::instance/ssoins-example000000000",
    },
  ],
  ...(tags ? { tags } : {}),
});

const run = (functionSource: string, sources: unknown[]) =>
  executeScriptRequest({
    protocolVersion: 1,
    nonce,
    type: "RUN_SCRIPT",
    payload: { functionSource, sources, previousIni: "" },
  });

const outputOf = (result: Awaited<ReturnType<typeof run>>) =>
  (result.payload as { kind: string; output?: string }).output ?? "";

const passThrough = "const pipeline = [(profiles) => profiles];";

describe("provider tags reach the first pipeline stage", () => {
  it("gives the first stage the merged sws_tags of a manual source", async () => {
    const result = await run(
      `const pipeline = [
        (profiles) => {
          if (profiles[0].values.sws_tags !== "team-a,prod")
            throw new Error(String(profiles[0].values.sws_tags));
          return profiles;
        },
      ];`,
      [ini("[first]\nregion = x\n", ["team-a", "prod"])],
    );

    expect(result.payload).toMatchObject({ kind: "output" });
    expect(outputOf(result)).toContain("sws_tags = team-a,prod");
  });

  it("appends provider tags after a profile's own tags without writing into the sealed profile", async () => {
    const result = await run(passThrough, [
      ini("[first]\nregion = x\nsws_tags = dev\n", ["team-a", "prod"]),
    ]);

    expect(outputOf(result)).toContain("sws_tags = dev,team-a,prod");
  });

  it("keeps an invalid own tag verbatim and appends the provider tags", async () => {
    const result = await run(passThrough, [
      ini("[first]\nregion = x\nsws_tags = Bad Tag\n", ["team-a", "prod"]),
    ]);

    expect(outputOf(result)).toContain("sws_tags = Bad Tag,team-a,prod");
  });

  it("does not append a tag the profile already has, whatever its case or spacing", () => {
    const [spaced] = profilesFromSources([
      {
        ...ini("[unused]\nregion = x\n"),
        profiles: [{ name: "first", values: { sws_tags: "dev, Team-A " } }],
        tags: ["team-a", "prod"],
      },
    ]);
    const [same] = profilesFromSources([
      {
        ...ini("[unused]\nregion = x\n"),
        profiles: [{ name: "first", values: { sws_tags: "prod,team-a" } }],
        tags: ["team-a", "prod"],
      },
    ]);

    expect(spaced.values.sws_tags).toBe("dev, Team-A ,prod");
    expect(same.values.sws_tags).toBe("prod,team-a");
  });

  it("writes only the provider tags when the profile's own sws_tags is blank", () => {
    const [blank] = profilesFromSources([
      {
        ...ini("[unused]\nregion = x\n"),
        profiles: [{ name: "first", values: { sws_tags: "  " } }],
        tags: ["team-a", "prod"],
      },
    ]);

    expect(blank.values.sws_tags).toBe("team-a,prod");
  });

  it("adds the provider tags to Identity Center assignment profiles", async () => {
    const result = await run(passThrough, [identityCenter(["team-a"])]);

    expect(outputOf(result)).toContain("sws_tags = team-a");
  });

  it("adds the provider tags to project profiles", async () => {
    const result = await run(passThrough, [projectSource(["team-a"])]);

    expect(outputOf(result)).toContain("sws_tags = team-a");
  });

  it("adds the provider tags to profiles returned by parseSource", async () => {
    const result = await run(
      `${passThrough}
      function parseSource(source) {
        return [{ name: "parsed", values: { region: source.tags.join("+") } }];
      }`,
      [{ ...ini('{"roles":[]}', ["team-a"]), profiles: null }],
    );

    expect(outputOf(result)).toContain("[profile parsed]");
    expect(outputOf(result)).toContain("region = team-a");
    expect(outputOf(result)).toContain("sws_tags = team-a");
  });
});

describe("profilesFromSources applies the provider tags", () => {
  it("passes a parseSource entry with non-object values through without throwing", () => {
    const profiles = profilesFromSources(
      [{ ...ini('{"roles":[]}', ["team-a"]), profiles: null }],
      () => [{ name: "a", values: null as unknown as Record<string, string> }],
    );

    expect(profiles).toEqual([{ name: "a", values: null, source: "manual" }]);
  });

  it("does not mutate frozen profile values", () => {
    const values = Object.freeze({ region: "x", sws_tags: "dev" });
    const source = {
      ...ini("[unused]\nregion = x\n"),
      profiles: Object.freeze([Object.freeze({ name: "first", values })]),
      tags: ["team-a", "prod"],
    };

    const [profile] = profilesFromSources([source]);

    expect(profile.values).toEqual({
      region: "x",
      sws_tags: "dev,team-a,prod",
    });
    expect(values).toEqual({ region: "x", sws_tags: "dev" });
  });

  it("returns the same values object when the profile already has every tag", () => {
    const values = { sws_tags: "prod,team-a" };
    const source = {
      ...ini("[unused]\nregion = x\n"),
      profiles: [{ name: "first", values }],
      tags: ["team-a", "prod"],
    };

    const [profile] = profilesFromSources([source]);

    expect(profile.values).toBe(values);
  });

  it("leaves the profiles of a source without tags as they are", () => {
    const profiles = profilesFromSources([identityCenter()]);

    expect(Object.keys(profiles[0].values).sort()).toEqual([
      "aws_account_name",
      "sso_account_id",
      "sso_role_name",
    ]);
  });
});

describe("the script sees each source's tags", () => {
  it("gives inspect a frozen tags array on every source, empty when none were sent", async () => {
    const result = await executeScriptRequest({
      protocolVersion: 1,
      nonce,
      type: "INSPECT_SCRIPT",
      payload: {
        functionSource: `function inspect(input) {
          return {
            tags: input.sources.map((s) => s.tags),
            frozen: input.sources.map((s) => Object.isFrozen(s.tags)),
          };
        }`,
        sources: [
          ini("[first]\nregion = x\n", ["team-a"]),
          { ...ini("[second]\nregion = y\n"), providerId: "second" },
        ],
        effective: [
          {
            profileName: "first",
            accountRef: "210987654321",
            roleName: "ReadOnly",
            displayName: null,
            region: null,
            color: null,
            usable: true,
            origin: "manual",
          },
        ],
      },
    });

    expect(result.payload).toEqual({
      kind: "inspection",
      result: '{"tags":[["team-a"],[]],"frozen":[true,true]}',
      truncated: false,
    });
  });
});
