import { describe, expect, it } from "vitest";
import { snapshotFromSessionListing } from "../src/domain/session-list-snapshot";
import type { ListedSession } from "../src/domain/console-federation";
import type { ObservedSessionRow } from "../src/domain/session";

const listed = (
  differentiator: string,
  roleName: string,
  overrides: Partial<ListedSession> = {},
): ListedSession => ({
  differentiator,
  principalArn: `arn:aws:sts::210987654321:assumed-role/${roleName}/alice`,
  accountAlias: "example-alias",
  expiresAt: 1_785_581_159_000,
  sessionId: null,
  authenticatedAt: null,
  ...overrides,
});

const currentRow = (differentiator: string): ObservedSessionRow => ({
  slotKey: `console.aws.amazon.com|${differentiator}`,
  identity: {
    accountId: "210987654321",
    accountName: "example-alias",
    principal:
      "arn:aws:sts::210987654321:assumed-role/AdministratorAccess/alice",
  },
  isCurrent: true,
  expiresAt: null,
});

describe("a snapshot built from AWS's own session list", () => {
  it("enumerates every listed session and leaves the current one out of the others", () => {
    const snapshot = snapshotFromSessionListing(
      {
        kind: "listed",
        sessions: [
          listed("210987654321-kbggs2rx", "AdministratorAccess"),
          listed("210987654321-e4fkiicv", "ReadOnlyAccess"),
        ],
      },
      currentRow("210987654321-kbggs2rx"),
      1_785_577_600_000,
    );
    expect(snapshot?.current?.slotKey).toBe(
      "console.aws.amazon.com|210987654321-kbggs2rx",
    );
    expect(snapshot?.otherSessions.map((row) => row.slotKey)).toEqual([
      "console.aws.amazon.com|210987654321-e4fkiicv",
    ]);
    expect(snapshot?.awsReportedSessionCount).toBe(2);
    expect(snapshot?.multiSessionState).toBe("enabled");
    expect(snapshot?.canAddIdentity).toBe(true);
    expect(snapshot?.observedAt).toBe(1_785_577_600_000);
  });

  it("reads the identity of a listed session out of the list, not out of a menu", () => {
    const snapshot = snapshotFromSessionListing(
      {
        kind: "listed",
        sessions: [listed("210987654321-e4fkiicv", "ReadOnlyAccess")],
      },
      null,
      1,
    );
    expect(snapshot?.otherSessions[0].identity).toEqual({
      accountId: "210987654321",
      accountName: "example-alias",
      principal: "arn:aws:sts::210987654321:assumed-role/ReadOnlyAccess/alice",
    });
    expect(snapshot?.otherSessions[0].isCurrent).toBe(false);
  });

  it("counts the sessions this browser holds even when no tab said which it is", () => {
    const snapshot = snapshotFromSessionListing(
      {
        kind: "listed",
        sessions: [
          listed("210987654321-a", "A"),
          listed("210987654321-b", "B"),
        ],
      },
      null,
      1,
    );
    expect(snapshot?.current).toBeNull();
    expect(snapshot?.otherSessions).toHaveLength(2);
    expect(snapshot?.awsReportedSessionCount).toBe(2);
  });

  it("reports a full browser as unable to take another identity", () => {
    const snapshot = snapshotFromSessionListing(
      {
        kind: "listed",
        sessions: ["a", "b", "c", "d", "e"].map((suffix) =>
          listed(`210987654321-${suffix}`, "ReadOnlyAccess"),
        ),
      },
      currentRow("210987654321-a"),
      1,
    );
    expect(snapshot?.awsReportedSessionCount).toBe(5);
    expect(snapshot?.canAddIdentity).toBe(false);
  });

  it("drops an entry whose differentiator cannot be a slot", () => {
    const snapshot = snapshotFromSessionListing(
      {
        kind: "listed",
        sessions: [
          listed("210987654321-kbggs2rx", "AdministratorAccess"),
          listed("not a differentiator", "ReadOnlyAccess"),
        ],
      },
      null,
      1,
    );
    expect(snapshot?.otherSessions.map((row) => row.slotKey)).toEqual([
      "console.aws.amazon.com|210987654321-kbggs2rx",
    ]);
    // The count is what AWS said it holds, not what could be turned into a row.
    expect(snapshot?.awsReportedSessionCount).toBe(2);
  });

  it("treats a browser with no list as the single session it is", () => {
    const snapshot = snapshotFromSessionListing(
      { kind: "absent" },
      currentRow("~single"),
      1,
    );
    expect(snapshot?.multiSessionState).toBe("disabled");
    expect(snapshot?.otherSessions).toEqual([]);
    expect(snapshot?.awsReportedSessionCount).toBe(1);
    expect(snapshot?.canAddIdentity).toBe(false);
  });

  it("says nothing at all when AWS did not answer", () => {
    expect(
      snapshotFromSessionListing(
        { kind: "unavailable" },
        currentRow("~single"),
        1,
      ),
    ).toBeNull();
  });

  it("holds no session when the list is empty and no tab said which it is", () => {
    const snapshot = snapshotFromSessionListing(
      { kind: "listed", sessions: [] },
      null,
      1,
    );
    expect(snapshot?.current).toBeNull();
    expect(snapshot?.otherSessions).toEqual([]);
    expect(snapshot?.awsReportedSessionCount).toBe(0);
  });
});
