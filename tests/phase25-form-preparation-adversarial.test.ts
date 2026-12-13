import { describe, expect, it } from "vitest";

import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import { ElevationCoordinator } from "../src/application/elevation-coordinator";
import { SessionService } from "../src/application/session-service";
import {
  SwitchRoleDomAdapter,
  type SwitchRoleDocument,
  type SwitchRoleElement,
} from "../src/content/signin/switch-role-dom-adapter";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import type {
  ProviderDiagnosticEvent,
  ProviderDiagnosticsSink,
} from "../src/domain/provider-diagnostics";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";

// Adversarial cases the happy-path trace test does not cover: a sendMessage
// rejection reaching the coordinator (not just the browser in isolation), two
// transitions racing for one tab, and an adapter that finds SOME of a
// renamed form but not all of it.

const rawIni = `[sso-base]
sso_account_id = 111111111111
target_role_name = AdministratorAccess

[org-alpha-admin]
aws_account_id = 222222222222
source_profile = sso-base
color = 112233

[org-beta-admin]
aws_account_id = 333333333333
target_role_name = AdministratorAccess
`;

const alphaUrl =
  "https://signin.aws.amazon.com/switchrole?account=222222222222&roleName=AdministratorAccess";

const activeAt = (revision: number): ActiveConfiguration => {
  const graph = resolveConfiguration(parseIni(rawIni, "tolerant"));
  return {
    schemaVersion: 1,
    rawIni,
    revision,
    graph,
    diagnostics: graph.diagnostics,
  };
};

class MemoryTransitions implements PendingTransitionRepository {
  values = new Map<
    string,
    Parameters<PendingTransitionRepository["save"]>[0]
  >();
  async readAll() {
    return [...this.values.values()];
  }
  async save(value: Parameters<PendingTransitionRepository["save"]>[0]) {
    if (
      ["confirmed", "manual_fallback", "expired", "cancelled"].includes(
        value.state,
      )
    )
      this.values.delete(value.transitionId);
    else this.values.set(value.transitionId, structuredClone(value));
  }
  async remove(id: string) {
    this.values.delete(id);
  }
}

class MemoryDiagnostics implements ProviderDiagnosticsSink {
  events: ProviderDiagnosticEvent[] = [];
  async append(event: ProviderDiagnosticEvent): Promise<void> {
    this.events.push(event);
  }
  codes(): string[] {
    return this.events.map((event) => event.code);
  }
  find(code: string): ProviderDiagnosticEvent | undefined {
    return this.events.find((event) => event.code === code);
  }
}

let nextId = 0;
const coordinator = (
  browser?: Partial<ConstructorParameters<typeof ElevationCoordinator>[3]>,
) => {
  const transitions = new MemoryTransitions();
  const diagnostics = new MemoryDiagnostics();
  const ids = ["switch-a", "switch-b", "switch-c", "switch-d"];
  const instance = new ElevationCoordinator(
    new ConfigurationService({
      read: async () => activeAt(7),
      write: async () => undefined,
    }),
    new SessionService(),
    transitions,
    {
      resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
      submitConsoleSwitch: async () => ({ ok: true, submittedAt: 1000 }),
      ...browser,
    },
    () => 1000,
    () => ids[nextId++ % ids.length],
    undefined,
    diagnostics,
  );
  return { coordinator: instance, transitions, diagnostics };
};

describe("A Console tab that cannot produce a token", () => {
  it("abandons the transition and records CONSOLE_SWITCH_NOT_SUBMITTED with the token code, not a silent null", async () => {
    const h = coordinator({
      submitConsoleSwitch: async () => ({
        ok: false,
        code: "CONSOLE_SWITCH_TOKEN_UNAVAILABLE",
      }),
    });

    const started = await h.coordinator.startDirect("org-alpha-admin");

    expect(started).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_TOKEN_UNAVAILABLE",
    });
    expect(await h.transitions.readAll()).toHaveLength(0);
    expect(h.diagnostics.find("CONSOLE_SWITCH_NOT_SUBMITTED")).toMatchObject({
      level: "error",
      detail: expect.stringContaining("code=CONSOLE_SWITCH_TOKEN_UNAVAILABLE"),
    });
  });
});

describe("No Console page at all and none can be opened", () => {
  it("refuses by name instead of leaving a pending record nothing will ever advance", async () => {
    const h = coordinator({ resolveConsoleTab: async () => null });

    const started = await h.coordinator.startDirect("org-alpha-admin");

    expect(started).toEqual({ ok: false, code: "CONSOLE_TAB_UNAVAILABLE" });
    expect(await h.transitions.readAll()).toHaveLength(0);
    expect(h.diagnostics.find("CONSOLE_SWITCH_TAB_UNAVAILABLE")).toMatchObject({
      level: "error",
      detail: expect.stringContaining("code=CONSOLE_TAB_UNAVAILABLE"),
    });
  });
});

describe("The account field is missing from an otherwise-present form", () => {
  const preparation = {
    transitionId: "switch-1",
    sourceIdentitySlotKey: null,
    accountRef: "222222222222",
    roleName: "AdministratorAccess",
    displayName: null,
    color: null,
  };

  const emptyForm = (
    fields: Record<string, SwitchRoleElement | null>,
  ): SwitchRoleDocument => ({
    location: { href: alphaUrl } as Location,
    querySelector: (query) => fields[query] ?? null,
    querySelectorAll: () => [],
  });

  it("names 'account' as the field it could not find, not a generic failure", () => {
    // The role field exists (AWS still renders it); only the account box is
    // gone — the exact shape of a redesign that drops one input.
    const role: SwitchRoleElement = {
      value: "",
      textContent: null,
      getAttribute: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
    };
    const adapter = new SwitchRoleDomAdapter(
      emptyForm({ "input[name='roleName']": role }),
    );

    const result = adapter.prepare(preparation);

    expect(result).toEqual({
      kind: "manual_fallback",
      code: "SWITCH_ROLE_FORM_UNSUPPORTED",
      field: "account",
    });
    // The role field must not have been touched: filling half a form and
    // reporting a field-scoped refusal would be worse than filling none.
    expect(role.value).toBe("");
  });
});

describe("The adapter's fallback scan does not fill a field it cannot uniquely identify", () => {
  class ElementFake implements SwitchRoleElement {
    value?: string;
    checked?: boolean;
    textContent: string | null = "";
    attrs = new Map<string, string>();
    constructor(input: Partial<ElementFake> = {}) {
      Object.assign(this, input);
    }
    getAttribute(name: string): string | null {
      return this.attrs.get(name) ?? null;
    }
    querySelector(): SwitchRoleElement | null {
      return null;
    }
    querySelectorAll(): ArrayLike<SwitchRoleElement> {
      return [];
    }
  }

  it("refuses when two inputs are equally plausible matches for the same field, rather than guessing", () => {
    const account = new ElementFake({ value: "" });
    account.attrs.set("name", "account_id");
    // Two candidates for the SAME field, both renamed the same way — a
    // redesign that duplicates a form (e.g. a hidden legacy fallback field)
    // must not have one of them filled at random.
    const accountDuplicate = new ElementFake({ value: "" });
    accountDuplicate.attrs.set("name", "account_number");
    const role = new ElementFake({ value: "" });
    role.attrs.set("name", "role_name");

    const document: SwitchRoleDocument = {
      location: { href: alphaUrl } as Location,
      querySelector: () => null,
      querySelectorAll: (query) =>
        query === "input" ? [account, accountDuplicate, role] : [],
    };

    const result = new SwitchRoleDomAdapter(document).prepare({
      transitionId: "switch-1",
      sourceIdentitySlotKey: null,
      accountRef: "222222222222",
      roleName: "AdministratorAccess",
      displayName: null,
      color: null,
    });

    expect(result).toEqual({
      kind: "manual_fallback",
      code: "SWITCH_ROLE_FORM_UNSUPPORTED",
      field: "account",
    });
    expect(account.value).toBe("");
    expect(accountDuplicate.value).toBe("");
  });
});

// WHAT USED TO BE HERE: a rejected `chrome.tabs.sendMessage` to a Console page,
// checked for two things — that it became CONSOLE_SWITCH_MESSAGE_NOT_DELIVERED
// rather than a fabricated answer, and that the rejection's own text (which can
// carry page-origin detail) never reached a diagnostic. Both were about the
// single-session switch, which was made BY the page; it is gone
// (`spec/single-session-の畳み方.md`) and a multi-session switch never messages a
// page at all.
//
// The privacy rule it also guarded — no page content in a diagnostic detail —
// still holds for the request path, where the notes carry a fixed vocabulary of
// transport codes and never a body.
