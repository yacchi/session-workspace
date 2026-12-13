import { describe, expect, it } from "vitest";

import { collectStateReport } from "../src/application/state-report";
import type { ActiveConfiguration } from "../src/application/configuration-service";
import { ConfigurationService } from "../src/application/configuration-service";
import {
  ElevationCoordinator,
  type ElevationBrowser,
} from "../src/application/elevation-coordinator";
import { SessionService } from "../src/application/session-service";
import { resolveConfiguration } from "../src/domain/configuration";
import {
  DIAGNOSTIC_ERROR_CATEGORIES,
  diagnosticErrorCategory,
} from "../src/domain/diagnostic-error-category";
import { parseIni } from "../src/domain/ini";
import {
  appendProviderDiagnosticEvent,
  type ProviderDiagnosticEvent,
} from "../src/domain/provider-diagnostics";
import { renderStateReport } from "../src/domain/state-report";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";
import { storeHolding } from "./session-snapshot-surfaces";

// WHAT A CAUGHT THROW PUT INTO A RING THAT PERSISTS.
//
// `String(error)` includes the message, and the message is written by whoever
// threw: fetch, an AWS response, the SDK, the browser. So nothing on this side
// has read it. The ring outlives the run and is also what a reader pastes into
// a state report when they ask somebody for help — which is how an account
// number or a token-shaped string in a message reaches a stranger.
//
// `PROVIDER_DIAGNOSTIC_DETAIL_KEYS` exists to make that impossible by
// construction. A message written into `status` walks straight past it: the
// key is on the list, and the text under it was never read by anyone here.

// Nothing here is anybody's. The account number is one this repository invents
// (`tests/theme.test.ts` holds the list) and the token is a JWT header with
// `alg: none` over invented text — a hostile SHAPE, and nothing more.
const INVENTED_ACCOUNT = "999999999999";
const INVENTED_TOKEN = "eyJhbGciOiJub25lIn0.nOtAreAlToKeN.x";
const hostile = (): Error =>
  new Error(
    `AssumeRole for ${INVENTED_ACCOUNT} refused (${INVENTED_TOKEN}) at /switchrole`,
  );
const leaked = [INVENTED_ACCOUNT, INVENTED_TOKEN, "AssumeRole", "switchrole"];

const rawIni = `[credential]
aws_account_id = 111111111111
role_name = MainRole

[working]
source_profile = credential
role_arn = arn:aws:iam::222222222222:role/path/WorkingRole
`;
const active = (): ActiveConfiguration => {
  const graph = resolveConfiguration(parseIni(rawIni));
  return { schemaVersion: 1, rawIni, revision: 4, graph, diagnostics: [] };
};

// The production sink, not a spy: this is the shape that survives a reload, and
// the redaction has to hold in the thing that is actually kept.
class Ring {
  events: readonly ProviderDiagnosticEvent[] = [];
  append = async (event: ProviderDiagnosticEvent): Promise<void> => {
    this.events = appendProviderDiagnosticEvent(this.events, event);
  };
}

// Records the request, then refuses everything after it: the first save lands
// and the second throws, which is the shape the issue path catches.
const failingTransitions = (thrown: unknown): PendingTransitionRepository => {
  const values = new Map<string, never>();
  let saves = 0;
  return {
    readAll: async () => [...values.values()],
    remove: async (id: string) => void values.delete(id),
    save: async () => {
      saves += 1;
      if (saves > 1) throw thrown;
    },
  };
};

const issueWith = async (thrown: unknown): Promise<Ring> => {
  const ring = new Ring();
  const coordinator = new ElevationCoordinator(
    new ConfigurationService({
      read: async () => active(),
      write: async () => undefined,
    }),
    new SessionService(),
    failingTransitions(thrown),
    {
      resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
      submitConsoleSwitch: async () => ({ ok: true, submittedAt: 120 }),
      issueConsoleSession: async () => ({
        ok: true,
        tabId: 7,
        issuedAt: 110,
        expiresAt: 9_999,
      }),
    } satisfies ElevationBrowser,
    () => 100,
    () => "issue-failing",
    undefined,
    ring,
  );

  expect(await coordinator.startDirect("working")).toEqual({
    ok: false,
    code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED",
  });
  return ring;
};

const failure = (ring: Ring): ProviderDiagnosticEvent => {
  const event = ring.events.find(
    (entry) => entry.code === "CONSOLE_SESSION_ISSUE_FAILED",
  );
  expect(event).toBeDefined();
  return event!;
};

describe("An issue that died on a throw nobody here wrote", () => {
  it("keeps none of what the throw said", async () => {
    const detail = failure(await issueWith(hostile())).detail ?? "";

    for (const secret of leaked) expect(detail).not.toContain(secret);
  });

  it("still says what it was and where it stopped", async () => {
    const event = failure(await issueWith(hostile()));

    expect(event.code).toBe("CONSOLE_SESSION_ISSUE_FAILED");
    expect(event.detail).toContain("phase=recording_the_destination");
    expect(event.detail).toContain("profile=working");
  });

  // A plain `Error` says nothing beyond its message, and its message is the one
  // thing that cannot be written down — so it is not a category, it is the
  // absence of one.
  it("calls a throw it cannot place `unknown`", async () => {
    expect(failure(await issueWith(hostile())).detail).toContain(
      "status=unknown",
    );
    expect(failure(await issueWith("a bare string")).detail).toContain(
      "status=unknown",
    );
  });

  // WHAT THE PLATFORM ITSELF SAID, which is the part nobody wrote by hand.
  it("names the kinds the platform can be asked for", async () => {
    for (const [thrown, category] of [
      [new TypeError(INVENTED_TOKEN), "type"],
      [new SyntaxError(INVENTED_TOKEN), "syntax"],
      [new RangeError(INVENTED_TOKEN), "range"],
      [new DOMException(INVENTED_TOKEN, "QuotaExceededError"), "quota"],
      [new DOMException(INVENTED_TOKEN, "AbortError"), "aborted"],
      // A `DOMException` kind nobody chose a word for stays unplaced rather
      // than travelling under its own name.
      [new DOMException(INVENTED_TOKEN, "InvalidStateError"), "unknown"],
    ] as const) {
      const detail = failure(await issueWith(thrown)).detail ?? "";
      expect(detail).toContain(`status=${category}`);
      expect(detail).not.toContain(INVENTED_TOKEN);
    }
  });

  it("says one of a closed list and nothing else", () => {
    expect(DIAGNOSTIC_ERROR_CATEGORIES).toContain(
      diagnosticErrorCategory(hostile()),
    );
  });
});

// AND THE REPORT IS WHERE IT LEAVES THE MACHINE.
//
// The ring is not private the moment it is written down: the state report
// prints every event's detail verbatim, and the reader pastes that into a chat
// with somebody they are asking for help. This walks the whole way.
describe("The state report a reader pastes", () => {
  it("carries nothing the throw said either", async () => {
    const ring = await issueWith(hostile());
    const area = (store: Record<string, unknown>) => ({
      async get(keys: string[]) {
        return Object.fromEntries(
          keys.flatMap((key) => (key in store ? [[key, store[key]]] : [])),
        );
      },
    });

    const report = await collectStateReport({
      local: area({ "extension.loadedAt": 900_000 }),
      session: area({
        "configuration.provider.diagnostics": structuredClone(ring.events),
      }),
      product: {
        version: "1.2.3",
        revision: "rev-9",
        commit: "a1b2c3d",
        modified: false,
      },
      now: () => 1_000_000,
      inspectStore: storeHolding([]),
      tabs: async () => ({ open: 0, here: null, console: [] }),
    });
    const rendered = renderStateReport(report);

    // It is there — otherwise this passes by saying nothing at all.
    expect(rendered).toContain("CONSOLE_SESSION_ISSUE_FAILED");
    for (const secret of leaked) {
      expect(rendered).not.toContain(secret);
      expect(JSON.stringify(report)).not.toContain(secret);
    }
  });
});
