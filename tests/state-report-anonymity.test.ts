import { describe, expect, it } from "vitest";

import {
  renderStateReport,
  type StateReport,
} from "../src/domain/state-report";
import { anonymizeStateReport } from "../src/domain/state-report-anonymity";

import {
  DIFFERENTIATOR,
  blankReport,
  namedReport,
} from "./state-report-fixture";

const NAMES = [
  "quartz",
  "marigold",
  "444444444444",
  "example.com",
  "@",
  "arn:",
  "quartzrole",
  "bucket",
  "person",
  "corp",
];

const lowered = (value: string): string => value.toLowerCase();

describe("the anonymized state report", () => {
  it("prints none of the names, accounts, mail addresses or ARN text", () => {
    const rendered = renderStateReport(namedReport());
    for (const name of NAMES) expect(lowered(rendered)).not.toContain(name);
    expect(rendered).not.toMatch(/\b\d{12}\b/);
    expect(rendered).toContain("names      anonymized");
  });

  it("keeps the names when they are asked for", () => {
    const rendered = renderStateReport(namedReport(), "included");
    expect(rendered).toContain("names      included");
    expect(rendered).toContain("quartz-lantern-admin");
    expect(rendered).toContain("444444444444");
  });

  it("gives one pseudonym to a slot wherever it appears, as a key or a differentiator", () => {
    const report = anonymizeStateReport(namedReport());
    const slot = report.sessions[0]?.slot;
    expect(slot).toBe("slot-1");
    expect(report.tabs.here).toBe(slot);
    expect(report.tabs.console[0]?.slot).toBe(slot);
    expect(report.recoveries[0]?.slot).toBe(slot);
    if (report.entry.kind !== "evaluated")
      throw new Error("expected decisions");
    expect(report.entry.decisions[0]?.slot).toBe(slot);
    expect(report.entry.decisions[0]?.source).toBe(slot);
    expect(report.entry.decisions[0]?.sourceCandidates).toEqual([slot]);
    expect(report.diagnostics[1]?.detail).toContain(`slot=${slot}`);
    expect(DIFFERENTIATOR).not.toBe(slot);
  });

  it("gives one pseudonym to a profile across the sessions, the profiles, the lifecycle and the details", () => {
    const report = anonymizeStateReport(namedReport());
    const profile = report.sessions[0]?.evidenceProfile;
    expect(profile).toBe("profile-1");
    expect(report.sessions[0]?.entryProfile).toBe(profile);
    expect(report.profilesOfInterest[0]?.name).toBe(profile);
    expect(report.lifecycle[0]?.profile).toBe(profile);
    expect(report.recoveries[0]?.profile).toBe(profile);
    expect(report.diagnostics[0]?.detail).toContain(`profile=${profile}`);
    expect(report.acts[0]?.detail).toContain(`profile=${profile}`);
  });

  it("gives a provider one pseudonym for its id, its name and the providerId of its events", () => {
    const report = anonymizeStateReport({
      ...namedReport(),
      sessions: [],
    });
    const provider = report.providers?.[0];
    expect(provider?.id).toBe("provider-1");
    expect(provider?.name).toBe("provider-1");
    expect(report.diagnostics[0]?.providerId).toBe("provider-1");
  });

  it("resolves derivedFrom to the provider it names", () => {
    const base = namedReport();
    const provider = base.providers?.[0];
    if (!provider) throw new Error("fixture has a provider");
    const report = anonymizeStateReport({
      ...base,
      providers: [{ ...provider, derivedFrom: provider.name }],
    });
    expect(report.providers?.[0]?.derivedFrom).toBe(
      report.providers?.[0]?.name,
    );
  });

  it("maps the same role name in two accounts to one role pseudonym and keeps the principal's structure", () => {
    const base = blankReport();
    const report = anonymizeStateReport({
      ...base,
      sessions: [
        sessionWith(
          "arn:aws:sts::444444444444:assumed-role/OpsRole/alpha@example.com",
        ),
        sessionWith("arn:aws:sts::333333333333:assumed-role/OpsRole/beta"),
        sessionWith("arn:aws:iam::333333333333:root"),
        sessionWith("not an ARN at all"),
      ],
    });
    expect(report.sessions.map((session) => session.principal)).toEqual([
      "assumed-role/role-1/user-1",
      "assumed-role/role-1/user-2",
      "root",
      "other-1",
    ]);
  });

  it("keeps null, the dash and absent values as they are", () => {
    const report = anonymizeStateReport({
      ...blankReport(),
      sessions: [sessionWith(null)],
      lifecycle: [{ kind: "sign_out", state: "requested", profile: "—" }],
    });
    expect(report.sessions[0]?.principal).toBeNull();
    expect(report.sessions[0]?.accountId).toBeNull();
    expect(report.lifecycle[0]?.profile).toBe("—");
  });

  it("keeps the relations, depths, counts, codes and times", () => {
    const report = anonymizeStateReport(namedReport());
    if (report.entry.kind !== "evaluated")
      throw new Error("expected decisions");
    expect(report.entry.decisions[0]).toMatchObject({
      route: "from-session",
      declineReason: null,
      depth: 1,
      configurationRevision: 4,
      observedAt: 1_800_000_000_000,
      issuer: "available",
      freshness: { kind: "current" },
    });
    expect(report.sessions[0]).toMatchObject({
      generation: 3,
      activationEpoch: 2,
      expiresAt: 1_800_000_900_000,
      status: "active",
    });
    expect(report.diagnostics[0]?.code).toBe("SOURCE_FETCH_FAILED");
  });

  it("maps each detail key by what its values are: numbers stay, codes stay, names become pseudonyms", () => {
    const report = anonymizeStateReport(namedReport());
    expect(report.diagnostics[1]?.detail).toBe(
      `profile=profile-2 slot=slot-1 count=2 observedBefore=1800000000000 observedAfter=1800000000100`,
    );
    expect(report.diagnostics[0]?.detail).toBe(
      "profile=profile-1 host=host-1 source=s3 status=denied",
    );
  });

  it("maps a truncated detail value to its full name when that name is unambiguous", () => {
    const report = anonymizeStateReport(namedReport());
    expect(report.profilesOfInterest[1]?.name).toBe("profile-2");
    expect(report.diagnostics[1]?.detail).toContain("profile=profile-2");
  });

  it("gives a truncated detail value that matches two names a number of its own", () => {
    const prefix = `north-${"a".repeat(58)}`;
    const report = anonymizeStateReport({
      ...blankReport(),
      profilesOfInterest: [
        {
          name: `${prefix}-alpha`,
          usable: true,
          hasSource: false,
          route: "assignment",
          lengthIsConfigurable: false,
        },
        {
          name: `${prefix}-beta`,
          usable: true,
          hasSource: false,
          route: "assignment",
          lengthIsConfigurable: false,
        },
      ],
      diagnostics: [
        {
          at: 1_800_000_000_000,
          providerId: "popup",
          area: "popup",
          level: "info",
          code: "POPUP_NOTE",
          detail: `profile=${prefix}`,
        },
      ],
    });
    expect(report.diagnostics[0]?.detail).toBe("profile=other-1");
  });

  it("does not match a whole short detail value to a longer name it starts", () => {
    const report = anonymizeStateReport({
      ...blankReport(),
      profilesOfInterest: [
        {
          name: "dev-admin",
          usable: true,
          hasSource: false,
          route: "assignment",
          lengthIsConfigurable: false,
        },
        {
          name: "dev",
          usable: true,
          hasSource: false,
          route: "assignment",
          lengthIsConfigurable: false,
        },
      ],
      diagnostics: [
        {
          at: 1_800_000_000_000,
          providerId: "popup",
          area: "popup",
          level: "info",
          code: "POPUP_NOTE",
          detail: "profile=dev",
        },
      ],
    });
    expect(report.profilesOfInterest.map((item) => item.name)).toEqual([
      "profile-1",
      "profile-2",
    ]);
    expect(report.diagnostics[0]?.detail).toBe("profile=profile-2");
  });

  it("does not confuse a real name that looks like a pseudonym with the pseudonym it is given", () => {
    const report = anonymizeStateReport({
      ...blankReport(),
      profilesOfInterest: [
        {
          name: "profile-2",
          usable: true,
          hasSource: false,
          route: "assignment",
          lengthIsConfigurable: false,
        },
        {
          name: "dev",
          usable: true,
          hasSource: false,
          route: "assignment",
          lengthIsConfigurable: false,
        },
      ],
    });
    expect(report.profilesOfInterest.map((item) => item.name)).toEqual([
      "profile-1",
      "profile-2",
    ]);
  });

  it("hides a detail that is not made of known key=value pairs", () => {
    const report = anonymizeStateReport(namedReport());
    expect(report.diagnostics[2]?.detail).toBeUndefined();
    expect(report.diagnostics[2]?.code).toBe("POPUP_NOTE");
  });

  it("keeps the known values of the settings and gives unknown ones a pseudonym", () => {
    const report = anonymizeStateReport({
      ...blankReport(),
      settings: {
        locale: "en",
        theme: "marigold-team",
        lifecycleAutomationEnabled: true,
        consoleEnhancements: ["quartz-lantern"],
      },
    });
    expect(report.settings).toEqual({
      locale: "en",
      theme: "other-1",
      lifecycleAutomationEnabled: true,
      consoleEnhancements: ["other-2"],
    });
  });
});

const sessionWith = (
  principal: string | null,
): StateReport["sessions"][number] => ({
  slot: "console.aws.amazon.com|333333333333-fixture",
  evidenceProfile: null,
  evidenceConfidence: "unknown",
  entryProfile: null,
  resolution: "none",
  identityCandidates: 0,
  status: "active",
  credentialOrigin: "switch",
  originalProvenance: "unknown",
  credentialSourceSlot: null,
  accountId: null,
  principal,
  expiresAt: null,
  expirationSource: "unknown",
  tabs: 0,
  generation: 0,
  activationEpoch: 0,
});
