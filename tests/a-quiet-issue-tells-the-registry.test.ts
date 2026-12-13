import { describe, expect, it, vi } from "vitest";
import { SessionService } from "../src/application/session-service";
import { ConfigurationService } from "../src/application/configuration-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import { extractIdentitySlotKey } from "../src/domain/session";
import { ConsoleSessionListingSource } from "../src/infrastructure/console-session-listing";

// A QUIET ISSUE OPENS NO TAB, so no page ever reports the session it made.
//
// `coordinateSessionWorkspace` reads AWS's list only after a Console page has
// answered — the page says which session it is, the list completes the rest.
// After an issue there is no page, so the reconcile learns nothing, and the
// record went on saying `expired` while the session it described ran for
// another hour.

const rawIni = `[sandbox]
aws_account_id = 210987654321
role_name = ReadOnlyAccess
`;
const graph = resolveConfiguration(parseIni(rawIni));
const configuration = () =>
  new ConfigurationService({
    read: async () => ({
      schemaVersion: 1 as const,
      rawIni,
      revision: 3,
      graph,
      diagnostics: graph.diagnostics,
    }),
    write: async () => undefined,
  });

const slot = extractIdentitySlotKey(
  "https://210987654321-bu4vzqga.ap-northeast-1.console.aws.amazon.com/",
)!;

const stubChrome = (tabs: Array<{ id: number; url: string }>): void => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      tabs: {
        query: async () => tabs.map((tab) => ({ ...tab, incognito: false })),
      },
    },
  });
};

describe("a session issued with nothing on screen", () => {
  it("reaches the registry, from the list, with no page involved", async () => {
    stubChrome([]);
    const { observeSessionListing } = await import(
      "../src/background/message-router"
    );
    const sessions = new SessionService();

    const answered = await observeSessionListing(
      sessions,
      configuration(),
      {
        read: async () => ({
          kind: "listed" as const,
          sessions: [
            {
              differentiator: "210987654321-bu4vzqga",
              principalArn:
                "arn:aws:sts::210987654321:assumed-role/ReadOnlyAccess/reader",
              accountAlias: null,
              expiresAt: 1_787_562_761_000,
              sessionId: "s-1",
              authenticatedAt: 1_787_559_161_000,
            },
          ],
        }),
      },
      () => 1_787_559_200_000,
    );

    expect(answered).toBe(true);
    expect(
      sessions.records().find((record) => record.identitySlotKey === slot),
    ).toMatchObject({
      status: "active",
      // AWS's own number, which is the whole reason to ask it.
      expiresAt: 1_787_562_761_000,
      expirationSource: "exact",
    });
  });

  // THE READER'S PAGES STAY ATTACHED. The reconciler rebuilds every record's
  // tab list from the tabs it is handed, so a caller that passed none would
  // detach every page from its session on the way past.
  it("does not detach the pages already open on their sessions", async () => {
    stubChrome([
      {
        id: 11,
        url: "https://210987654321-bu4vzqga.ap-northeast-1.console.aws.amazon.com/ec2",
      },
    ]);
    vi.resetModules();
    const { observeSessionListing } = await import(
      "../src/background/message-router"
    );
    const sessions = new SessionService();

    await observeSessionListing(
      sessions,
      configuration(),
      {
        read: async () => ({
          kind: "listed" as const,
          sessions: [
            {
              differentiator: "210987654321-bu4vzqga",
              principalArn:
                "arn:aws:sts::210987654321:assumed-role/ReadOnlyAccess/reader",
              accountAlias: null,
              expiresAt: 1_787_562_761_000,
              sessionId: "s-1",
              authenticatedAt: 1_787_559_161_000,
            },
          ],
        }),
      },
      () => 1_787_559_200_000,
    );

    expect(
      sessions.records().find((record) => record.identitySlotKey === slot)
        ?.tabIds,
    ).toEqual([11]);
  });

  // A Console that publishes no list says nothing here, and saying nothing is
  // the right answer: there is no page to complete it with.
  it("answers nothing when there is no list to read", async () => {
    stubChrome([]);
    vi.resetModules();
    const { observeSessionListing } = await import(
      "../src/background/message-router"
    );
    const sessions = new SessionService();

    expect(
      await observeSessionListing(sessions, configuration(), {
        read: async () => ({ kind: "absent" as const }),
      }),
    ).toBe(false);
    expect(sessions.records()).toEqual([]);
  });

  it("is not handed the list taken before the issue when asked fresh", async () => {
    stubChrome([]);
    vi.resetModules();
    const { observeSessionListing } = await import(
      "../src/background/message-router"
    );
    const row = (expirySeconds: number, sessionId: string) => ({
      differentiator: "210987654321-bu4vzqga",
      principal_arn:
        "arn:aws:sts::210987654321:assumed-role/ReadOnlyAccess/reader",
      account_alias: null,
      expiry: expirySeconds,
      auth_time: expirySeconds - 3_600,
      session_id: sessionId,
    });
    const answers = [
      { sessions: [row(1_787_559_000, "s-old")] },
      { sessions: [row(1_787_566_000, "s-new")] },
    ];
    let asked = 0;
    const source = new ConsoleSessionListingSource(
      (async () =>
        new Response(JSON.stringify(answers[asked++]), {
          status: 200,
        })) as typeof fetch,
      () => 1_787_559_100_000,
    );
    const sessions = new SessionService();
    sessions.observe(
      {
        adapterVersion: 1,
        observedAt: 1_787_558_000_000,
        current: null,
        otherSessions: [
          {
            slotKey: slot,
            identity: {
              accountId: "210987654321",
              accountName: null,
              principal:
                "arn:aws:sts::210987654321:assumed-role/ReadOnlyAccess/reader",
            },
            isCurrent: false,
            expiresAt: 1_787_559_000_000,
          },
        ],
        awsReportedSessionCount: 1,
        canAddIdentity: true,
        multiSessionState: "enabled",
        enumerated: true,
        diagnostics: [],
      },
      [],
      Object.values(graph.profilesByName),
      3,
    );
    await sessions.lapseExpired(1_787_559_050_000);
    expect(sessions.records()[0].status).toBe("expired");

    await source.read();
    await observeSessionListing(
      sessions,
      configuration(),
      source,
      () => 1_787_559_100_000,
      true,
    );

    expect(asked).toBe(2);
    expect(sessions.records()[0]).toMatchObject({
      status: "active",
      expiresAt: 1_787_566_000_000,
    });
  });
});
