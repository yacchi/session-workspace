import { describe, expect, it } from "vitest";
import { parseIni } from "../src/domain/ini";
import { identityCenterConnectionsOfIni } from "../src/domain/identity-center-from-config";
import { writeProviderEditBack } from "../src/domain/provider-session-write-back";
import type { ProviderEntry } from "../src/domain/provider-integration";

type S3ProviderEntry = Extract<ProviderEntry, { kind: "s3" }>;

const PORTAL = "https://ssoins-example000000000.portal.eu-west-1.app.aws";

const connections = (text: string) =>
  identityCenterConnectionsOfIni(
    parseIni(text, "tolerant", { allowNoProfiles: true })!,
  );

describe("a session's region taken from its start URL", () => {
  it("reads the region of a portal start URL when sso_region is absent", () => {
    const [found] = connections(
      `[sso-session lab]\nsso_start_url = ${PORTAL}\nsws_sources = identity-center\n`,
    );
    expect(found?.deployment.oidcRegion).toBe("eu-west-1");
  });

  it("keeps a written sso_region over the start URL's", () => {
    const [found] = connections(
      `[sso-session lab]\nsso_start_url = ${PORTAL}\nsso_region = us-east-1\n`,
    );
    expect(found?.deployment.oidcRegion).toBe("us-east-1");
  });

  it("still needs sso_region for an awsapps start URL", () => {
    expect(
      connections(
        "[sso-session lab]\nsso_start_url = https://example.awsapps.com/start\nsws_sources = identity-center\n",
      ),
    ).toEqual([]);
  });

  it("writes an edit back into a session without sso_region and adds none", () => {
    const raw = `[sso-session lab]\nsso_start_url = ${PORTAL}\nsws_sources = identity-center\n`;
    const entry: S3ProviderEntry = {
      id: "s3-lab",
      name: "lab",
      kind: "s3",
      enabled: true,
      sources: ["identity-center"],
      region: "",
      bucket: "",
      key: "",
      awsDeployment: {
        kind: "identity-center",
        startUrl: PORTAL,
        oidcRegion: "eu-west-1",
      },
      fetchIdentity: null,
      derivedFrom: "lab",
    };
    const result = writeProviderEditBack(raw, entry, entry);
    expect(result.ok && result.text).toBe(raw);
  });
});
