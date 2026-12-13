import { describe, expect, it } from "vitest";
import fc from "fast-check";

import type { ActiveConfiguration } from "../src/application/configuration-service";
import { evaluateDirectSwitch } from "../src/application/elevation-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import type { AwsSessionRecord, IdentitySlotKey } from "../src/domain/session";
import {
  enterableNow,
  sessionRouteOf,
  type SessionEntryKind,
} from "../src/domain/session-route";

const ENTRY_KINDS: readonly SessionEntryKind[] = [
  "assignment",
  "assumed-from-assignment",
  "chain",
  "unreachable",
  "unknown",
];
const NAMES = ["a", "b", "c", "d", "e", "f"];
const UNKNOWN = "unknown-profile";
const ACCOUNTS = ["210987654321", "123456789012"];
const SSO_ROLES = ["ReadOnlyAccess", "AdministratorAccess"];
const ARN_ROLES = ["TeamAdmin", "Auditor"];
const PRINCIPAL_ROLES = [...SSO_ROLES, ...ARN_ROLES, "Base"];
const SSO_SECTION = [
  "[sso-session corp]",
  "sso_start_url = https://example.awsapps.com/start",
  "sso_region = us-east-1",
].join("\n");

type Shape =
  | { kind: "idc"; account: number; role: number; arn: boolean }
  | {
      kind: "chain";
      source: number;
      account: number;
      role: number;
      split: boolean;
    }
  | { kind: "static"; account: number; role: number };

interface Profile {
  shape: Shape;
}

type Walk = "idc" | "static" | "missing" | "cycle";

const indexArb = (max: number): fc.Arbitrary<number> =>
  fc.integer({ min: 0, max });

const shapeArb: fc.Arbitrary<Shape> = fc.oneof(
  fc.record({
    kind: fc.constant("idc" as const),
    account: indexArb(1),
    role: indexArb(1),
    arn: fc.boolean(),
  }),
  fc.record({
    kind: fc.constant("chain" as const),
    source: indexArb(NAMES.length - 1),
    account: indexArb(1),
    role: indexArb(1),
    split: fc.boolean(),
  }),
  fc.record({
    kind: fc.constant("static" as const),
    account: indexArb(1),
    role: indexArb(1),
  }),
);

const profileArb: fc.Arbitrary<Profile> = fc.record({ shape: shapeArb });

const configArb = fc.array(profileArb, { minLength: 1, maxLength: 6 });

const recordSpecArb = fc.record({
  own: fc.boolean(),
  account: indexArb(1),
  role: indexArb(PRINCIPAL_ROLES.length - 1),
});

const roleArn = (account: number, role: number): string =>
  `arn:aws:iam::${ACCOUNTS[account]}:role/${ARN_ROLES[role]}`;

const renderProfile = ({ shape }: Profile, name: string) => {
  const lines = [`[profile ${name}]`];
  if (shape.kind === "idc") {
    lines.push(
      "sso_session = corp",
      `sso_account_id = ${ACCOUNTS[shape.account]}`,
      `sso_role_name = ${SSO_ROLES[shape.role]}`,
    );
    if (shape.arn)
      lines.push(`role_arn = ${roleArn(shape.account, shape.role)}`);
  } else if (shape.kind === "chain") {
    lines.push(`source_profile = ${NAMES[shape.source]}`);
    if (shape.split)
      lines.push(
        `aws_account_id = ${ACCOUNTS[shape.account]}`,
        `role_name = ${SSO_ROLES[shape.role]}`,
        `target_role_name = ${ARN_ROLES[shape.role]}`,
      );
    else lines.push(`role_arn = ${roleArn(shape.account, shape.role)}`);
  } else {
    lines.push(
      `role_arn = ${roleArn(shape.account, shape.role)}`,
      "credential_source = Environment",
    );
  }
  return lines.join("\n");
};

const renderIni = (profiles: Profile[]): string =>
  [
    SSO_SECTION,
    ...profiles.map((profile, i) => renderProfile(profile, NAMES[i])),
  ].join("\n\n") + "\n";

const withActive = (ini: string): ActiveConfiguration => {
  const graph = resolveConfiguration(parseIni(ini));
  return {
    schemaVersion: 1,
    rawIni: ini,
    revision: 1,
    graph,
    diagnostics: graph.diagnostics,
  };
};

const walkOf = (profiles: Profile[], start: number): Walk => {
  const seen = new Set<number>();
  let current = start;
  for (;;) {
    const profile: Profile | undefined = profiles[current];
    if (profile === undefined) return "missing";
    if (seen.has(current)) return "cycle";
    seen.add(current);
    if (profile.shape.kind === "idc") return "idc";
    if (profile.shape.kind === "static") return "static";
    current = profile.shape.source;
  }
};

const openRecord = (
  index: number,
  accountId: string,
  principal: string,
): AwsSessionRecord => ({
  identitySlotKey: `console.aws.amazon.com|slot-${index}` as IdentitySlotKey,
  originalProvenance: "unknown",
  generation: 1,
  activationEpoch: 1,
  sessionId: null,
  identityObservedAt: 0,
  incarnationAt: 0,
  pendingContinuityBoundary: null,
  identity: { accountId, accountName: null, principal },
  matchedProfileName: null,
  matchConfidence: "unknown",
  credentialSourceProfileName: null,
  credentialSourceSlotKey: null,
  credentialSourceActivationEpoch: null,
  credentialOrigin: "switch",
  transitionId: null,
  tabIds: [index + 1],
  arrivalOrdinal: index + 1,
  firstObservedAt: 1,
  lastObservedAt: 1,
  lastRefreshedAt: null,
  lastDeactivatedAt: null,
  confirmedAssumedAt: null,
  expiresAt: null,
  expirationSource: "unknown",
  status: "active",
});

describe("route decision properties", () => {
  it("every profile name, known or not, gets a well-formed route that terminates on cyclic configs", () => {
    let cycles = 0;
    fc.assert(
      fc.property(configArb, (profiles) => {
        const ini = renderIni(profiles);
        const graph = withActive(ini).graph;
        if (profiles.some((_, i) => walkOf(profiles, i) === "cycle")) cycles++;
        for (const name of [...NAMES, UNKNOWN]) {
          const route = sessionRouteOf(graph, name);
          expect(ENTRY_KINDS, ini).toContain(route.entry);
          expect(route.hops === null, ini).toBe(
            route.entry === "unreachable" || route.entry === "unknown",
          );
        }
      }),
    );
    expect(cycles).toBeGreaterThan(0);
  });

  it("a chain that is cyclic or names a missing profile is unreachable unless it carries an assignment", () => {
    let broken = 0;
    fc.assert(
      fc.property(configArb, (profiles) => {
        const ini = renderIni(profiles);
        const graph = withActive(ini).graph;
        profiles.forEach((_, i) => {
          const walk = walkOf(profiles, i);
          if (walk !== "missing" && walk !== "cycle") return;
          broken++;
          expect(sessionRouteOf(graph, NAMES[i]).entry, ini).toBe(
            "unreachable",
          );
        });
      }),
    );
    expect(broken).toBeGreaterThan(0);
  });

  it("assuming a role from a source adds exactly one hop to the source's hops", () => {
    let pairs = 0;
    fc.assert(
      fc.property(configArb, (profiles) => {
        const ini = renderIni(profiles);
        const graph = withActive(ini).graph;
        profiles.forEach((profile, i) => {
          if (profile.shape.kind !== "chain") return;
          const source = profile.shape.source;
          if (profiles[source] === undefined) return;
          const route = sessionRouteOf(graph, NAMES[i]);
          const sourceRoute = sessionRouteOf(graph, NAMES[source]);
          if (
            route.entry !== "assumed-from-assignment" ||
            sourceRoute.entry !== "assumed-from-assignment"
          )
            return;
          pairs++;
          expect(route.hops, ini).toBe((sourceRoute.hops ?? 0) + 1);
        });
      }),
    );
    expect(pairs).toBeGreaterThan(0);
  });

  it("the length is configurable exactly for an assignment or an assignment hop of zero", () => {
    let configurable = 0;
    fc.assert(
      fc.property(configArb, (profiles) => {
        const ini = renderIni(profiles);
        const graph = withActive(ini).graph;
        for (const name of [...NAMES, UNKNOWN]) {
          const route = sessionRouteOf(graph, name);
          if (route.lengthIsConfigurable) configurable++;
          expect(route.lengthIsConfigurable, ini).toBe(
            route.entry === "assignment" ||
              (route.entry === "assumed-from-assignment" && route.hops === 0),
          );
        }
      }),
    );
    expect(configurable).toBeGreaterThan(0);
  });

  it("a route two or more hops deep is enterable only with itself or its source running, and running only helps", () => {
    let constrained = 0;
    fc.assert(
      fc.property(
        configArb,
        fc.subarray(NAMES),
        fc.subarray(NAMES),
        (profiles, running, extra) => {
          const ini = renderIni(profiles);
          const graph = withActive(ini).graph;
          const runningSet = new Set(running);
          const widened = new Set([...running, ...extra]);
          profiles.forEach((profile, i) => {
            const name = NAMES[i];
            const route = sessionRouteOf(graph, name);
            const result = enterableNow(graph, name, runningSet);
            if (
              route.entry !== "assumed-from-assignment" ||
              (route.hops ?? 0) < 2
            ) {
              expect(result, ini).toBe(true);
            } else {
              constrained++;
              const source =
                profile.shape.kind === "chain"
                  ? NAMES[profile.shape.source]
                  : null;
              expect(result, ini).toBe(
                runningSet.has(name) ||
                  (source !== null && runningSet.has(source)),
              );
            }
            if (result)
              expect(enterableNow(graph, name, widened), ini).toBe(true);
          });
        },
      ),
    );
    expect(constrained).toBeGreaterThan(0);
  });

  it("an Identity Center rooted profile never takes a same-account record as its source", () => {
    let withSameAccount = 0;
    fc.assert(
      fc.property(
        configArb,
        fc.array(recordSpecArb, { maxLength: 4 }),
        (profiles, specs) => {
          const ini = renderIni(profiles);
          const active = withActive(ini);
          profiles.forEach((_, i) => {
            const name = NAMES[i];
            const route = sessionRouteOf(active.graph, name);
            if (
              route.entry !== "assignment" &&
              route.entry !== "assumed-from-assignment"
            )
              return;
            const target = active.graph.profilesByName[name];
            if (!target) return;
            const records = specs.map((spec, k) =>
              spec.own
                ? openRecord(
                    k,
                    target.accountRef,
                    `arn:aws:iam::${target.accountRef}:role/${target.roleName}`,
                  )
                : openRecord(
                    k,
                    ACCOUNTS[spec.account],
                    `arn:aws:iam::${ACCOUNTS[spec.account]}:role/${PRINCIPAL_ROLES[spec.role]}`,
                  ),
            );
            if (records.some((r) => r.identity.accountId === target.accountRef))
              withSameAccount++;
            const keys = new Set(records.map((r) => r.identitySlotKey));
            const option = evaluateDirectSwitch(
              active,
              name,
              records,
              keys,
              true,
            );
            expect(option?.sourceChoice, ini).not.toBe("same-account");
          });
        },
      ),
    );
    expect(withSameAccount).toBeGreaterThan(0);
  });
});
