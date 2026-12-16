import { describe, expect, it } from "vitest";
import { providerCopy } from "../src/application/provider-ui";
import { collectStateReport } from "../src/application/state-report";
import {
  EMPTY_ORGANIZATION_RECORD,
  ORGANIZATION_STORAGE_KEY,
  validateOrganizationRecord,
  type OrganizationRecord,
} from "../src/domain/organization-record";
import type { OrganizationDocument } from "../src/domain/organization-document";
import { ORGANIZATION_SETTINGS_OPEN } from "../src/domain/organization-gate";
import { renderStateReport } from "../src/domain/state-report";
import { blankStoreSection, storeHolding } from "./session-snapshot-surfaces";

// THE ALLOWLIST IS THE POINT.
//
// A report assembled by walking storage and deleting the secrets leaks
// whatever key is added next, silently, and the person pasting it has no way
// to know. These fix the other arrangement: the report asks for named keys,
// and the renderer takes a type that has nowhere to put anything else.
const SECRET = "eyJhbGciOi.THIS-IS-A-REFRESH-TOKEN.xxxxx";

const local: Record<string, unknown> = {
  "settings.ui": {
    schemaVersion: 1,
    locale: "system",
    theme: "dark",
    lifecycleAutomationEnabled: true,
    renewBeforeMinutes: 10,
    autoRefreshIntervalMinutes: 0,
    sessionEntry: "issue",
    consoleEnhancements: { headerTint: true, renewalNotice: false },
  },
  "configuration.active": {
    revision: 12,
    graph: {
      profilesByName: {
        "sandbox-admin": {
          usable: true,
          identityCenterBase: {},
        },
        base: { usable: true },
      },
      diagnostics: [{ code: "PROFILE_UNUSABLE" }, { code: "PROFILE_UNUSABLE" }],
    },
  },
  "sessions.registry": {
    records: [
      {
        identitySlotKey: "console.aws.amazon.com|210987654321-abcd",
        matchedProfileName: "sandbox-admin",
        matchConfidence: "confirmed",
        status: "active",
        credentialOrigin: "issue",
        originalProvenance: "unknown",
        identity: {
          accountId: "210987654321",
          principal: "arn:aws:sts::210987654321:assumed-role/Admin/reader",
        },
        expiresAt: 1_800_000,
        expirationSource: "exact",
        tabIds: [1, 2],
        generation: 1,
        activationEpoch: 3,
      },
    ],
  },
  // Kept across reloads, and so read from LOCAL. These are the acts.
  "session.acts": [
    {
      at: 1_000,
      providerId: "session-switch",
      level: "info",
      area: "switch",
      code: "CONSOLE_SESSION_ISSUED",
      detail: "profile=sandbox-admin",
    },
  ],
  // WHAT THE ROUTE WAS ACTUALLY DECIDED FROM. Written by whoever could ask the
  // issuer; a report cannot, which is why this is read rather than recomputed.
  "session.entryDecisions": {
    schemaVersion: 2,
    decisions: [
      {
        target: {
          identitySlotKey: "console.aws.amazon.com|210987654321-abcd",
          activationEpoch: 3,
        },
        source: null,
        route: "reissue",
        declineReason: null,
        depth: 0,
        sourceCandidates: [],
        observedAt: 0,
        configurationRevision: 12,
        issuer: "available",
        issuerObservedAt: 880_000,
        issuerExpiresAt: 1_180_000,
      },
    ],
  },
  "extension.loadedAt": 900_000,
  "lifecycle.pending": { schemaVersion: 1, items: [] },
};
const session: Record<string, unknown> = {
  "session.renewalRuntime": {
    paused: false,
    entries: [{}],
    refusals: [],
    unscheduled: [{ profileName: "sandbox-admin", reason: "not-enabled" }],
  },
  "session.recovery": { schemaVersion: 1, recoveries: [], tabs: [] },
  // NOT ASKED FOR, and the report must not find it.
  "configuration.provider.auth.s3-abc": { opaqueToken: SECRET },
  // THE RING IS HERE, in session storage, stored as the array itself. The
  // report looked for it in local, under a `.events` field it does not have,
  // so every report ever pasted said `diagnostics (0)` — which reads as
  // "nothing went wrong" and meant "nobody looked". The fixture used to encode
  // the same two mistakes, which is why no test caught them.
  "configuration.provider.diagnostics": [
    {
      at: 1_000,
      providerId: "session-switch",
      level: "error",
      area: "switch",
      code: "SWITCH_REFUSED",
    },
  ],
};

const area = (store: Record<string, unknown>) => ({
  asked: [] as string[],
  async get(keys: string[]) {
    this.asked.push(...keys);
    return Object.fromEntries(
      keys.flatMap((key) => (key in store ? [[key, store[key]]] : [])),
    );
  },
});

const collect = async () => {
  const localArea = area(local);
  const sessionArea = area(session);
  const report = await collectStateReport({
    local: localArea,
    session: sessionArea,
    product: {
      version: "1.2.3",
      revision: "rev-9",
      commit: "a1b2c3d",
      modified: true,
    },
    now: () => 1_000_000,
    // THE FIXTURE'S OWN RECORDS, handed in rather than read off
    // `sessions.registry`: which surface is the registry is not this test's
    // subject, and after the cutover that key is a frozen artifact.
    inspectStore: storeHolding(
      (local["sessions.registry"] as { records: unknown[] }).records,
    ),
    tabs: async () => ({
      open: 22,
      here: "console.aws.amazon.com|210987654321-abcd",
      console: [
        {
          id: 7,
          slot: "console.aws.amazon.com|210987654321-abcd",
          group: "Sandbox",
        },
        {
          id: 8,
          slot: "console.aws.amazon.com|210987654321-w7ntveq2",
          group: null,
        },
      ],
    }),
  });
  return { report, asked: [...localArea.asked, ...sessionArea.asked] };
};

describe("the state report", () => {
  it("never asks storage for the keys that hold credentials", async () => {
    const { asked } = await collect();

    for (const key of asked) {
      expect(key).not.toBe("configuration.provider.auth.s3-abc");
      if (typeof key === "string")
        expect(key).not.toMatch(/^configuration\.provider\.auth/);
    }
    // And it does not ask for everything, which is the way that mistake gets
    // made: `get(null)` returns the token whether or not anybody wanted it.
    expect(asked).not.toContain(null);
    expect(asked.length).toBeGreaterThan(0);
  });

  it("carries no credential into the rendered text, even one sitting in storage", async () => {
    const { report } = await collect();

    const rendered = renderStateReport(report);
    expect(rendered).not.toContain(SECRET);
    expect(rendered).not.toContain("refreshToken");
    expect(rendered).not.toContain("opaqueToken");
    expect(JSON.stringify(report)).not.toContain(SECRET);
  });

  it("says the things a fault is diagnosed from", async () => {
    const { report } = await collect();
    const rendered = renderStateReport(report);

    // The reader's own identifiers, on purpose: they are what makes a report
    // answerable. 決定 2026-08-24.
    expect(rendered).toContain("sandbox-admin");
    expect(rendered).toContain("210987654321");
    // The three fields that decide whether a session reaches the list at all.
    expect(rendered).toContain("origin issue");
    expect(rendered).toContain("provenance unknown");
    expect(rendered).toContain("(confirmed)");
    // What the configuration says about the profile the record claims. The
    // disagreement between those two sides is invisible from either alone.
    expect(rendered).toContain("sandbox-admin  usable true");
    // WHICH WAY IN THIS PROFILE HAS, computed from the configuration — printed
    // beside `route=` in the acts, which is what the issue actually did. The
    // line used to say `idc-assignment`, which was `Boolean(identityCenterBase)`
    // and therefore true for a role ASSUMED from an assignment as well as for an
    // assignment itself. It read as an answer to "how many hops is this" and
    // was not one. 2026-08-24.
    expect(rendered).toContain("route ");
    expect(rendered).not.toContain("entry issue");
    expect(rendered).not.toContain("unreadable");
    expect(report.settings).not.toHaveProperty("sessionEntry");
    // And why nothing is armed.
    expect(rendered).toContain("sandbox-admin=not-enabled");
    expect(rendered).toContain("1.2.3 (rev-9)");
  });

  it("reads the diagnostic ring from where the ring actually is", async () => {
    const { report } = await collect();

    expect(report.diagnostics.map((event) => event.code)).toEqual([
      "SWITCH_REFUSED",
    ]);
    expect(renderStateReport(report)).toContain("SWITCH_REFUSED");
  });

  it("shows how often a diagnostic row happened, and when it first did, in UTC", async () => {
    const { report } = await collect();
    const base = {
      providerId: "session-switch",
      level: "warn" as const,
      area: "session" as const,
      code: "X",
    };
    const rendered = renderStateReport({
      ...report,
      diagnostics: [
        {
          ...base,
          at: Date.UTC(2026, 0, 1, 10, 0, 5),
          firstAt: Date.UTC(2026, 0, 1, 10, 0, 0),
          count: 3,
          detail: "code=a",
        },
        {
          ...base,
          at: Date.UTC(2026, 0, 1, 10, 0, 5),
          count: 3,
          detail: "code=b",
        },
        {
          ...base,
          at: Date.UTC(2026, 0, 1, 10, 0, 5),
          firstAt: Date.UTC(2026, 0, 1, 10, 0, 0),
          count: 2,
          detail: undefined,
        },
        {
          ...base,
          at: Date.UTC(2026, 0, 1, 10, 0, 5),
          detail: "code=c",
        },
      ],
    });
    const lines = rendered.split("\n");

    expect(lines).toContain(
      "  10:00:05 warn session X code=a ×3 10:00:00–10:00:05",
    );
    expect(lines).toContain("  10:00:05 warn session X code=b ×3");
    expect(lines).toContain("  10:00:05 warn session X ×2 10:00:00–10:00:05");
    expect(lines).toContain("  10:00:05 warn session X code=c");
  });

  it("keeps the acts count as x2, not the diagnostics mark", async () => {
    const { report } = await collect();
    const rendered = renderStateReport({
      ...report,
      diagnostics: [],
      acts: [
        {
          at: Date.UTC(2026, 0, 1, 10, 0, 5),
          providerId: "session-switch",
          level: "info",
          area: "switch",
          code: "X",
          count: 2,
        },
      ],
    });

    expect(rendered).toContain(" info X x2\n");
    expect(rendered).not.toContain("×");
  });

  // WHAT THE EXTENSION DID, kept where a reload cannot reach it. Reloading is
  // the first thing anybody does when a session behaves strangely, and the ring
  // above does not survive it: 実測 2026-08-24, a session appeared that nobody
  // had asked for, and the record of who made it had been wiped by the reload
  // that went looking.
  it("keeps the acts apart from the run's own noise", async () => {
    const { report } = await collect();
    const rendered = renderStateReport(report);

    expect(report.acts.map((event) => event.code)).toEqual([
      "CONSOLE_SESSION_ISSUED",
    ]);
    expect(rendered).toContain("kept across reloads");
    expect(rendered).toContain("CONSOLE_SESSION_ISSUED");
  });

  // THE READER'S OWN WINDOW, which nothing else in the report describes.
  //
  // Three questions in one day could not be answered from it — which tab is in
  // front, why a tab is not in its group, which open session a list is missing.
  // All three are facts about the browser, and every session fact in the report
  // is what the EXTENSION believes. 実測 2026-08-25.
  it("says what the reader's own window holds", async () => {
    const { report } = await collect();
    const rendered = renderStateReport(report);

    // WHERE THE EXTENSION BELIEVES THE READER IS. Not which tab is in front:
    // this report is made BY the options page, so that answer is always the
    // options page — a fact about where somebody had to go to make the report.
    // 報告 2026-08-25.
    // SAID ONCE, AND AS A SLOT. Marked on every tab row of that slot, a reader
    // with the same session open twice got two marks — "you are on both of
    // these", which is not a thing. 報告 2026-08-25.
    expect(rendered).toContain("here console.aws.amazon.com|210987654321-abcd");
    expect(rendered).not.toContain("↩");
    expect(rendered).toContain("group Sandbox");
    // AND THE CONSOLE TABS ONLY, with a count for the rest. Every tab put
    // sixteen empty rows in front of six useful ones, and a report nobody reads
    // through is a report nobody reads.
    expect(rendered).toContain("tabs (2 console, 22 open)");
  });

  // WHICH CODE IS RUNNING. A release build's revision is its version, which is
  // reproducible on purpose and therefore silent about the build — and during
  // development that is every build. Asked twice on 2026-08-25 whether a fix was
  // in a reader's browser, and guessed.
  it("says which source it was built from, and when it was loaded", async () => {
    const { report } = await collect();
    const rendered = renderStateReport(report);

    expect(report.loadedAt).toBe(900_000);
    expect(rendered).toContain("loaded 1970-01-01");
    // AND WHETHER IT WAS BUILT FROM EXACTLY THAT. A commit id alone lies
    // whenever the tree was dirty, which during development is most of the
    // time — the pair Go's build info carries, for the same reason.
    expect(rendered).toContain("a1b2c3d+modified");
  });

  it("does not claim a clean tree when there was no git to ask", () => {
    const rendered = renderStateReport({
      generatedAt: 0,
      loadedAt: null,
      product: {
        version: "1.2.3",
        revision: "rev-9",
        commit: null,
        modified: null,
      },
      settings: null,
      configuration: null,
      providers: null,
      store: blankStoreSection(),
      tabs: { open: 0, here: null, console: [] },
      profilesOfInterest: [],
      sessions: [],
      entry: { kind: "never-evaluated" },
      renewal: null,
      lifecycle: [],
      recoveries: [],
      acts: [],
      diagnostics: [],
    });

    expect(rendered).toContain("build      —");
    expect(rendered).not.toContain("modified");
  });

  // THE HIERARCHY IS ALLOWED TO MOVE, and the reason that was acceptable is
  // that the move can be REPRODUCED. It cannot be, from the answer alone: the
  // same record routes differently as sessions open and close and the
  // configuration is re-read. So the inputs are printed beside the answer.
  it("prints what an entry decision was reached from, not only its answer", async () => {
    const { report } = await collect();

    expect(report.entry).toEqual({
      kind: "evaluated",
      decisions: [
        {
          slot: "console.aws.amazon.com|210987654321-abcd",
          route: "reissue",
          declineReason: null,
          source: null,
          depth: 0,
          sourceCandidates: [],
          observedAt: 0,
          configurationRevision: 12,
          // THE ANSWER THAT WAS USED. A report cannot ask the issuer, so a
          // report that recomputed the route printed `unknown` beside a route
          // the popup had drawn from a live `available` — two answers, and
          // nothing saying which was the one that acted.
          issuer: "available",
          // The slot still holds the activation it was decided about, under
          // the configuration it was decided under.
          freshness: { kind: "current" },
        },
      ],
    });
  });

  // `unknown` IS A THIRD ANSWER, not a shade of `unavailable`: a build with no
  // issuer wired and one whose issuer said no must not read the same. The
  // report is the surface where the two used to be flattened into one.
  it("prints the issuer's own answer, and unknown only where none was had", async () => {
    const decisionsWith = async (
      issuer: string,
      issuerObservedAt: number | null,
    ) => {
      const report = await collectStateReport({
        local: area({
          ...local,
          "session.entryDecisions": {
            schemaVersion: 2,
            decisions: [
              {
                ...(
                  local["session.entryDecisions"] as {
                    decisions: Record<string, unknown>[];
                  }
                ).decisions[0],
                issuer,
                issuerObservedAt,
              },
            ],
          },
        }),
        session: area(session),
        product: {
          version: "1.2.3",
          revision: "rev-9",
          commit: null,
          modified: null,
        },
        now: () => 1_000_000,
        inspectStore: storeHolding(),
      });
      return report.entry.kind === "evaluated"
        ? report.entry.decisions.map((item) => item.issuer)
        : [report.entry.kind];
    };

    expect(await decisionsWith("available", 880_000)).toEqual(["available"]);
    expect(await decisionsWith("unavailable", 880_000)).toEqual([
      "unavailable",
    ]);
    expect(await decisionsWith("unknown", null)).toEqual(["unknown"]);
  });

  it("says why a session was left on its own", async () => {
    const localArea = area({
      ...local,
      "session.entryDecisions": {
        schemaVersion: 2,
        decisions: [
          {
            ...(
              local["session.entryDecisions"] as {
                decisions: Record<string, unknown>[];
              }
            ).decisions[0],
            route: "detached",
            declineReason: "configuration-unreachable",
          },
        ],
      },
    });
    const report = await collectStateReport({
      local: localArea,
      session: area(session),
      product: {
        version: "1.2.3",
        revision: "rev-9",
        commit: null,
        modified: null,
      },
      now: () => 1_000_000,
      inspectStore: storeHolding(),
    });

    expect(renderStateReport(report)).toContain(
      "route detached (configuration-unreachable)",
    );
  });

  it("names only the profiles a session claims, not the whole configuration", async () => {
    const { report } = await collect();

    expect(report.profilesOfInterest.map((item) => item.name)).toEqual([
      "sandbox-admin",
    ]);
  });

  it("is still a report when storage answers with nothing", async () => {
    const report = await collectStateReport({
      local: { get: async () => ({}) },
      session: { get: async () => ({}) },
      product: {
        version: "1.2.3",
        revision: "rev-9",
        commit: "a1b2c3d",
        modified: true,
      },
      now: () => 1_000_000,
      inspectStore: storeHolding(),
    });

    const rendered = renderStateReport(report);
    expect(rendered).toContain("sessions (0)");
    expect(rendered).toContain("none active");
  });

  it("is still a report when storage throws", async () => {
    const report = await collectStateReport({
      local: {
        get: async () => {
          throw new Error("nope");
        },
      },
      session: { get: async () => ({}) },
      product: {
        version: "1.2.3",
        revision: "rev-9",
        commit: "a1b2c3d",
        modified: true,
      },
      now: () => 1_000_000,
      inspectStore: storeHolding(),
    });

    expect(renderStateReport(report)).toContain("sessions (0)");
  });

  it("renders provider authorization and fetch state", async () => {
    const { report } = await collect();
    const rendered = renderStateReport({
      ...report,
      providers: [
        {
          id: "p-1",
          name: "Example Org",
          kind: "s3",
          enabled: true,
          method: "identity-center",
          authState: "expired",
          originsGranted: true,
          expiresAt: null,
          phase: "failure",
          failureCode: "AUTHORIZATION_EXPIRED",
          fetch: {
            lastAttemptAt: 995_000,
            lastOutcome: "failed",
            lastSuccessAt: 980_000,
            lastFailureCode: "AUTHORIZATION_EXPIRED",
          },
          derivedFrom: "corp",
          tags: ["home", "work"],
        },
        {
          id: "p-2",
          name: "Other",
          kind: "s3",
          enabled: false,
          method: null,
          authState: null,
          originsGranted: null,
          expiresAt: null,
          phase: null,
          failureCode: null,
          fetch: null,
          derivedFrom: null,
          tags: [],
        },
      ],
    });

    expect(rendered).toContain("providers (2)");
    expect(rendered).toContain(
      "  Example Org  id p-1  kind s3  enabled true  method identity-center",
    );
    expect(rendered).toContain(
      "    auth expired  origins granted  expires —  phase failure  failure AUTHORIZATION_EXPIRED",
    );
    expect(rendered).toContain(
      "    fetch failed 1970-01-01T00:16:35Z (+0m)  last ok 1970-01-01T00:16:20Z (+0m)  failure AUTHORIZATION_EXPIRED",
    );
    expect(rendered).toContain(
      "  Other  id p-2  kind s3  enabled false  method —",
    );
    expect(rendered).toContain(
      "    auth —  origins —  expires —  phase —  failure —",
    );
    expect(rendered).toContain("    fetch —");
    expect(rendered).toContain("    derivedFrom corp  tags home,work");
    expect(rendered).toContain("    derivedFrom —  tags —");
    expect(rendered).toContain("    fetch —\n    derivedFrom —  tags —");
    expect(rendered).toContain("\n    derivedFrom corp  tags home,work");
  });

  it("distinguishes unanswered and empty providers", async () => {
    const { report } = await collect();
    expect(renderStateReport(report)).toContain("providers\n  not answered");
    expect(renderStateReport({ ...report, providers: [] })).toContain(
      "providers (0)\n  none",
    );
  });

  it("collects providers without allowing a failed callback to escape", async () => {
    const absent = await collect();
    expect(absent.report.providers).toBeNull();

    const input = {
      local: area(local),
      session: area(session),
      product: absent.report.product,
      now: () => 1_000_000,
      inspectStore: storeHolding(),
    };
    const rejected = await collectStateReport({
      ...input,
      providers: async () => {
        throw new Error("unreachable");
      },
    });
    expect(rejected.providers).toBeNull();

    const lines = [
      {
        id: "p-1",
        name: "Example Org",
        kind: "s3",
        enabled: true,
        method: null,
        authState: null,
        originsGranted: null,
        expiresAt: null,
        phase: null,
        failureCode: null,
        fetch: null,
        derivedFrom: null,
        tags: [],
      },
    ] as const;
    const resolved = await collectStateReport({
      ...input,
      providers: async () => lines,
    });
    expect(resolved.providers).toBe(lines);
  });

  it("collects the linked tags and keys without letting a failed read escape", async () => {
    const { report } = await collect();
    const input = {
      local: area(local),
      session: area(session),
      product: report.product,
      now: () => 1_000_000,
      inspectStore: storeHolding(),
    };
    expect("iniLinks" in (await collectStateReport(input))).toBe(false);

    const links = { tags: ["prod"], settings: ["theme"] };
    const resolved = await collectStateReport({
      ...input,
      iniLinks: async () => links,
    });
    expect(resolved.iniLinks).toBe(links);

    const unreadable = await collectStateReport({
      ...input,
      iniLinks: async () => null,
    });
    expect(unreadable.iniLinks).toBeNull();

    const rejected = await collectStateReport({
      ...input,
      iniLinks: async () => {
        throw new Error("unreachable");
      },
    });
    expect(rejected.iniLinks).toBeNull();

    const thrown = await collectStateReport({
      ...input,
      iniLinks: () => {
        throw new Error("unreachable");
      },
    });
    expect(thrown.iniLinks).toBeNull();
  });

  it("lists the linked tags and keys in the settings block", async () => {
    const { report } = await collect();
    const withLinks = renderStateReport({
      ...report,
      iniLinks: {
        tags: ["prod", "dev"],
        settings: ["theme", "console_header_tint"],
      },
    });
    expect(withLinks).toContain(
      "  linked tags prod,dev  settings theme,console_header_tint\n\nconfiguration",
    );

    const empty = renderStateReport({
      ...report,
      iniLinks: { tags: [], settings: [] },
    });
    expect(empty).toContain("  linked tags —  settings —");

    const partial = renderStateReport({
      ...report,
      iniLinks: { tags: ["prod"], settings: [] },
    });
    expect(partial).toContain("  linked tags prod  settings —");

    expect(renderStateReport({ ...report, iniLinks: null })).toContain(
      "  linked —\n\nconfiguration",
    );

    const unreadableSettings = renderStateReport({
      ...report,
      settings: null,
      iniLinks: null,
    });
    expect(unreadableSettings).toContain(
      "settings\n  unreadable\n  linked —\n\nconfiguration",
    );

    const absent = renderStateReport(report);
    expect(absent).not.toContain("  linked");
  });

  it("does not render a provider secret", async () => {
    const { report } = await collect();
    const rendered = renderStateReport({
      ...report,
      providers: [
        {
          id: "p-1",
          name: "Example Org",
          kind: "s3",
          enabled: true,
          method: "identity-center",
          authState: "connected",
          originsGranted: true,
          expiresAt: null,
          phase: "success",
          failureCode: null,
          fetch: null,
          derivedFrom: null,
          tags: [],
        },
      ],
    });
    expect(rendered).not.toContain(SECRET);
  });
});

// THE REPORT AS A FILE, for the times it is not going into a message.
//
// A paste costs the reader a selection and their correspondent a wall of text.
// The same bytes and the same decision to hand them over — what changes is that
// nothing has to carry them in its body. 提案 2026-08-25.
//
// Read from the source, as the rest of this suite reads its wiring: there is no
// DOM here, and the two things that can break are both visible in the text —
// saving something other than what is on screen, and a permission creeping in.
describe("handing the report over without pasting it", () => {
  const read = (path: string): string =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require("node:fs") as typeof import("node:fs")).readFileSync(
      new URL(`../${path}`, import.meta.url),
      "utf8",
    );

  it("saves the bytes that are on screen, and nothing collected again", () => {
    const section = read("src/application/state-report-section.ts");
    const click = section.slice(section.indexOf("saveButton.addEventListener"));

    expect(click).toContain("options.saveFile?.(");
    // `output.value` is what the reader is looking at. A second collection
    // would hand over something they never saw.
    expect(click).toContain("output.value");
  });

  // A REPORT IS A PHOTOGRAPH, and this page is one people leave open. They go
  // and reproduce the fault in another tab, come back, and hand over what was
  // on screen before they left — 報告 2026-08-25, 「更新を忘れて取り出して
  // しまいそう」. Nothing said it was stale except a timestamp nobody reads
  // before pasting.
  it("takes the report again before handing it over, and shows what it sends", () => {
    const section = read("src/application/state-report-section.ts");
    for (const button of ["copyButton", "saveButton"]) {
      const click = section.slice(
        section.indexOf(`${button}.addEventListener`),
      );
      const body = click.slice(0, click.indexOf("\n  });"));
      // Refreshed FIRST, and the bytes still come from the box: the rule that
      // survives is that nothing is handed over which was never shown.
      expect(body.indexOf("await refresh()"), button).toBeGreaterThan(-1);
      expect(body.indexOf("await refresh()"), button).toBeLessThan(
        body.indexOf("output.value"),
      );
      // A read that failed leaves the box empty and says so. Handing over an
      // empty file would look like a report with nothing in it.
      expect(body, button).toContain("if (!output.value) return;");
    }
  });

  // AND WITHOUT BEING ASKED, when they come back to the page.
  it("takes it again when the reader returns, through both spellings of it", () => {
    expect(read("src/application/state-report-section.ts")).toContain(
      "options.whenTheReaderReturns?.(",
    );
    const page = read("src/options.ts");
    const wiring = page.slice(page.indexOf("whenTheReaderReturns: (comeBack)"));
    // Moving between tabs of one window fires `visibilitychange` and not
    // `focus`; coming back from another application fires `focus` and need not
    // fire the other. One listener would miss a way back.
    expect(wiring).toContain('document.addEventListener("visibilitychange"');
    expect(wiring).toContain('window.addEventListener("focus"');
    expect(wiring).toContain('document.visibilityState === "visible"');
  });

  it("offers it only where the page can save, and asks for no permission", () => {
    expect(read("src/application/state-report-section.ts")).toContain(
      "saveButton.hidden = options.saveFile === undefined",
    );
    const page = read("src/options.ts");
    const save = page.slice(page.indexOf("saveFile: (name, value)"));
    // An anchor with `download` is how a page hands its own bytes to the person
    // looking at it. `chrome.downloads` would do the same and would put a
    // permission warning on every install of the extension.
    expect(save).toContain("anchor.download = name");
    expect(page).not.toContain("chrome.downloads");
    expect(read("public/manifest.json")).not.toContain("downloads");
  });

  // A FILE NOBODY CAN NAME IS ONE NOBODY CAN ASK FOR. The name carries a
  // timestamp so that a second report does not overwrite the first, which makes
  // it exactly the thing a reader cannot retype: "ダウンロードに保存しました" left
  // them to go and look. 報告 2026-08-25.
  it("says which file it wrote, and puts that name on the clipboard", () => {
    const section = read("src/application/state-report-section.ts");
    const click = section.slice(section.indexOf("saveButton.addEventListener"));

    // The name, not the report: saving is for the times the bytes are NOT going
    // into a message, so the clipboard must not be filled with them.
    expect(click).toContain("options.writeClipboard(name)");
    expect(click).not.toContain("writeClipboard(output.value)");
    // And the file is saved whether or not the clipboard would take it.
    expect(click.indexOf("options.saveFile?.(")).toBeLessThan(
      click.indexOf("options.writeClipboard(name)"),
    );

    for (const locale of ["en", "ja"] as const) {
      const copy = providerCopy(locale);
      expect(copy.stateReportSaved("report-x.txt"), locale).toContain(
        "report-x.txt",
      );
      expect(copy.stateReportSavedNameCopied("report-x.txt"), locale).toContain(
        "report-x.txt",
      );
    }
  });
});

describe.runIf(ORGANIZATION_SETTINGS_OPEN)(
  "the organization in the state report",
  () => {
    const organizationDocument: OrganizationDocument = {
      version: 1,
      settings: {
        theme: { strength: "recommended", value: "dark" },
        consoleEnhancements: {
          tabGrouping: { strength: "fixed", value: true },
        },
      },
      tagRules: [
        { tag: "prod", listed: "always", color: "#d13212", strength: "fixed" },
      ],
      providers: [
        {
          id: "roles",
          strength: "recommended",
          kind: "s3",
          name: "Team roles",
          sources: ["identity-center", "s3"],
          region: "us-east-1",
          bucket: "example-config",
          key: "roles.ini",
          awsDeployment: {
            kind: "identity-center",
            startUrl: "https://example.awsapps.com/start",
            oidcRegion: "us-east-1",
          },
          fetchIdentity: {
            kind: "assignment",
            accountId: "111122223333",
            roleName: "ConfigReader",
          },
        },
      ],
      script: { source: "return 'SCRIPT-TEXT';" },
    };

    const applied: OrganizationRecord = {
      ...EMPTY_ORGANIZATION_RECORD,
      setup: {
        providerId: "identity-center-1",
        approved: true,
        location: {
          startUrl: "https://example.awsapps.com/start",
          region: "us-east-1",
          accountId: "111122223333",
          roleName: "ConfigReader",
        },
      },
      source: "setup",
      status: "applied",
      checkedAt: 940_000,
      certificateExpiresAt: 1_000_000 + 86_400_000,
      document: organizationDocument,
      skipped: ["provider:other"],
    };

    const collectWith = async (value: unknown) => {
      const report = await collectStateReport({
        local: area({ [ORGANIZATION_STORAGE_KEY]: value }),
        session: area({}),
        product: {
          version: "1.2.3",
          revision: "rev-9",
          commit: null,
          modified: null,
        },
        now: () => 1_000_000,
        inspectStore: storeHolding([]),
      });
      return { report, text: renderStateReport(report) };
    };

    it("renders the setup record and nothing that identifies the organization", async () => {
      expect(validateOrganizationRecord(applied)).toBe(true);
      const { report, text } = await collectWith(applied);

      expect(text).toContain(
        [
          "organization",
          "  source setup  status applied  approved yes",
          "  certificate expires 1970-01-02T00:16:40Z (+1440m)  checked 1970-01-01T00:15:40Z (-1m)",
          "  settings 1 fixed 1 recommended  tag rules 1 fixed 0 recommended  providers 0 fixed 1 recommended  script yes",
          "  skipped 1",
        ].join("\n"),
      );
      for (const leaked of [
        "111122223333",
        "example.awsapps.com",
        "ConfigReader",
        "example-config",
        "Team roles",
        "s3-org-roles",
        "provider:other",
        "SCRIPT-TEXT",
        "identity-center-1",
      ]) {
        expect(text, leaked).not.toContain(leaked);
        expect(JSON.stringify(report.organization), leaked).not.toContain(
          leaked,
        );
      }
    });

    it("shows the status the record has at this moment, not the one it was saved with", async () => {
      const { text } = await collectWith({
        ...applied,
        certificateExpiresAt: 999_000,
      });
      expect(text).toContain("status certificate-expired");
    });

    it("reports a managed document without a setup", async () => {
      const { text } = await collectWith({
        ...EMPTY_ORGANIZATION_RECORD,
        setup: null,
        source: "managed",
        status: "applied",
        document: { version: 1 },
      });
      expect(text).toContain("  source managed  status applied  approved —");
      expect(text).toContain(
        "  settings 0 fixed 0 recommended  tag rules 0 fixed 0 recommended  providers 0 fixed 0 recommended  script no",
      );
    });

    it("reports a setup nothing has been read for yet", async () => {
      const { text } = await collectWith({
        ...applied,
        status: null,
        document: null,
        checkedAt: null,
        certificateExpiresAt: null,
        skipped: [],
        setup: { ...applied.setup, approved: false },
      });
      expect(text).toContain(
        [
          "  source setup  status not read  approved no",
          "  certificate expires —  checked —",
          "  document —",
          "  skipped 0",
        ].join("\n"),
      );
    });

    it.each([
      ["an absent key", undefined],
      ["a malformed value", "garbage"],
      ["a record of another version", { version: 2 }],
    ])(
      "shows not set up for %s, and still renders the rest",
      async (_, value) => {
        const { report, text } = await collectWith(value);
        expect(report.organization).toBeNull();
        expect(text).toContain("organization\n  not set up");
        expect(text).toContain("sessions (0)");
      },
    );

    it("shows not set up when the report carries no organization", async () => {
      const { report } = await collectWith(undefined);
      const text = renderStateReport({ ...report, organization: undefined });
      expect(text).toContain("organization\n  not set up");
    });
  },
);

describe.runIf(!ORGANIZATION_SETTINGS_OPEN)(
  "the organization stays out of the state report while organization settings are closed",
  () => {
    const organizationDocument: OrganizationDocument = {
      version: 1,
      settings: {
        theme: { strength: "recommended", value: "dark" },
        consoleEnhancements: {
          tabGrouping: { strength: "fixed", value: true },
        },
      },
      tagRules: [
        { tag: "prod", listed: "always", color: "#d13212", strength: "fixed" },
      ],
      providers: [
        {
          id: "roles",
          strength: "recommended",
          kind: "s3",
          name: "Team roles",
          sources: ["identity-center", "s3"],
          region: "us-east-1",
          bucket: "example-config",
          key: "roles.ini",
          awsDeployment: {
            kind: "identity-center",
            startUrl: "https://example.awsapps.com/start",
            oidcRegion: "us-east-1",
          },
          fetchIdentity: {
            kind: "assignment",
            accountId: "111122223333",
            roleName: "ConfigReader",
          },
        },
      ],
      script: { source: "return 'SCRIPT-TEXT';" },
    };

    const applied: OrganizationRecord = {
      ...EMPTY_ORGANIZATION_RECORD,
      setup: {
        providerId: "identity-center-1",
        approved: true,
        location: {
          startUrl: "https://example.awsapps.com/start",
          region: "us-east-1",
          accountId: "111122223333",
          roleName: "ConfigReader",
        },
      },
      source: "setup",
      status: "applied",
      checkedAt: 940_000,
      certificateExpiresAt: 1_000_000 + 86_400_000,
      document: organizationDocument,
      skipped: ["provider:other"],
    };

    it("neither reads the stored record nor renders an organization section", async () => {
      const localArea = area({ [ORGANIZATION_STORAGE_KEY]: applied });
      const report = await collectStateReport({
        local: localArea,
        session: area({}),
        product: {
          version: "1.2.3",
          revision: "rev-9",
          commit: null,
          modified: null,
        },
        now: () => 1_000_000,
        inspectStore: storeHolding([]),
      });
      const text = renderStateReport(report);

      expect(localArea.asked).not.toContain(ORGANIZATION_STORAGE_KEY);
      expect(localArea.asked.length).toBeGreaterThan(0);
      expect(report.organization).toBeUndefined();
      expect(text.split("\n")).not.toContain("organization");
      expect(text).not.toContain("not set up");
      expect(text).not.toContain("\n\n\n");

      const lines = text.split("\n");
      const storeLine = lines.indexOf("session store");
      expect(storeLine).toBeGreaterThan(0);
      expect(lines[storeLine - 1]).toBe("");
      expect(lines[storeLine - 2]).not.toBe("");

      for (const leaked of [
        "111122223333",
        "example.awsapps.com",
        "ConfigReader",
      ]) {
        expect(text, leaked).not.toContain(leaked);
      }
    });
  },
);
