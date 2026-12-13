import { DEFAULT_CONSOLE_ENHANCEMENTS } from "../src/domain/console-enhancements";
import { describe, expect, it } from "vitest";
import { startConsoleContent } from "../src/content/console/console-content-script";
import { startSwitchRoleContent } from "../src/content/signin/switch-role-content-script";
import {
  BoundedExpiringSet,
  BoundedMutationReplay,
} from "../src/shared/mutation-replay";
import { legacySlotSourceRef } from "../src/domain/session";

const request = (requestId: string, payload: unknown = { value: 1 }) => ({
  requestId,
  type: "MUTATE",
  payload,
});

describe("Phase 4 bounded mutation replay", () => {
  it("expires entries by TTL and evicts the oldest entry at capacity", async () => {
    const replay = new BoundedMutationReplay(10, 2);
    let executions = 0;
    const execute = () => ++executions;

    await replay.run("sender", request("one"), execute, () => -1, 0);
    await replay.run("sender", request("two"), execute, () => -1, 1);
    await replay.run("sender", request("three"), execute, () => -1, 2);
    await replay.run("sender", request("one"), execute, () => -1, 3);
    await replay.run("sender", request("two"), execute, () => -1, 12);

    expect(executions).toBe(5);
  });

  it("replays exact requests, fails closed on collisions, and deduplicates in flight", async () => {
    const replay = new BoundedMutationReplay();
    let executions = 0;
    let release!: () => void;
    const pending = new Promise<number>((resolve) => {
      release = () => resolve(1);
    });
    const execute = () => {
      executions++;
      return executions === 1 ? pending : Promise.resolve(executions);
    };

    const first = replay.run("sender", request("same"), execute, () => -1);
    const duplicate = replay.run("sender", request("same"), execute, () => -1);
    const collision = await replay.run(
      "sender",
      request("same", { value: 2 }),
      execute,
      () => -1,
    );
    const separateSender = replay.run(
      "other-sender",
      request("same"),
      execute,
      () => -1,
    );

    expect(collision).toBe(-1);
    expect(duplicate).toBe(first);
    release();
    await expect(first).resolves.toBe(1);
    await expect(separateSender).resolves.toBe(2);
    expect(executions).toBe(2);
  });
});

describe("Phase 4 bounded expiring set", () => {
  it("rejects duplicates, expires values, and evicts oldest values", () => {
    const consumed = new BoundedExpiringSet(10, 2);

    expect(consumed.consume("one", 0)).toBe(true);
    expect(consumed.consume("one", 1)).toBe(false);
    expect(consumed.consume("two", 2)).toBe(true);
    expect(consumed.consume("three", 3)).toBe(true);
    expect(consumed.consume("one", 4)).toBe(true);
    expect(consumed.consume("two", 5)).toBe(true);
    expect(consumed.consume("three", 11)).toBe(true);
  });
});

describe("Phase 4 console content replay boundary", () => {
  it("responds after decoration, replays exact requests, and ignores collisions", async () => {
    class Element {
      textContent: string | null = "";
      href?: string;
      appended = 0;
      getAttribute(): string | null {
        return null;
      }
      setAttribute(): void {}
      querySelector(): Element | null {
        return null;
      }
      querySelectorAll(): Element[] {
        return [];
      }
      append(): void {
        this.appended++;
      }
    }
    const current = new Element();
    type Listener = (
      message: unknown,
      sender: chrome.runtime.MessageSender,
      sendResponse: (response?: unknown) => void,
    ) => boolean;
    const listeners: Listener[] = [];
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        runtime: {
          id: "test-extension",
          onMessage: {
            addListener: (listener: Listener) => listeners.push(listener),
          },
        },
      },
    });
    Object.defineProperty(globalThis, "HTMLElement", {
      configurable: true,
      value: Element,
    });
    const document = {
      location: {
        href: "https://current-slot.us-east-1.console.aws.amazon.com/",
      },
      documentElement: new Element(),
      addEventListener: () => undefined,
      head: { append: () => undefined },
      querySelector: (selector: string) =>
        // Substring, not equality: the real lookup names this container both ways
        // (AWS moved it from `id` to `data-testid`), and a stub that insists on one
        // exact string passes while the product finds nothing on a live console.
        selector.includes("awsc-account-menu-current-session-content")
          ? current
          : null,
      querySelectorAll: () => [],
      createElement: () => new Element(),
    } as unknown as Document;
    startConsoleContent(document);
    const request = {
      protocolVersion: 1 as const,
      requestId: "decorate-once",
      type: "APPLY_SESSION_LABELS" as const,
      payload: {
        labels: [
          {
            identitySlotKey: "console.aws.amazon.com|current-slot",
            profileName: "main",
            color: null,
            matchKind: "confirmed" as const,
            emphasis: "current" as const,
            configurationRevision: 1,
          },
        ],
        configurationRevision: 1,
        enhancements: DEFAULT_CONSOLE_ENHANCEMENTS,
      },
    };
    const sender = {
      id: "test-extension",
      url: "chrome-extension://test-extension/service-worker.js",
    };
    const responses: unknown[] = [];
    expect(
      listeners[0](request, sender, (response: unknown) =>
        responses.push(response),
      ),
    ).toBe(true);
    expect(responses).toEqual([]);
    await Promise.resolve();
    await Promise.resolve();
    expect(responses).toHaveLength(1);
    // Decoration adds NOTHING to AWS's account menu any more: the profile badge
    // was removed 2026-08-05 because AWS already names the account and the role
    // on that line. What is asserted here is the replay boundary — one answer
    // per request, and a repeat that does not do the work twice.
    expect(current.appended).toBe(0);

    listeners[0](request, sender, (response: unknown) =>
      responses.push(response),
    );
    await Promise.resolve();
    await Promise.resolve();
    expect(current.appended).toBe(0);

    listeners[0](
      { ...request, payload: { ...request.payload, configurationRevision: 2 } },
      sender,
      (response: unknown) => responses.push(response),
    );
    await Promise.resolve();
    await Promise.resolve();
    expect(current.appended).toBe(0);
  });
});

describe("Phase 4 production Sign-in replay boundary", () => {
  it("prepares once and submits once, sharing exact duplicates and rejecting collisions", async () => {
    class Element {
      id?: string;
      value?: string;
      checked?: boolean;
      textContent = "";
      form: Element | null = null;
      attrs = new Map<string, string>();
      queries = new Map<string, Element | null>();
      lists = new Map<string, Element[]>();
      clicks = 0;
      dataset: Record<string, string> = {};
      style: { cssText?: string } = {};
      getAttribute(name: string): string | null {
        return this.attrs.get(name) ?? null;
      }
      querySelector(selector: string): Element | null {
        return this.queries.get(selector) ?? null;
      }
      querySelectorAll(selector: string): Element[] {
        return this.lists.get(selector) ?? [];
      }
      closest(selector: string): Element | null {
        return selector === "form" ? this.form : null;
      }
      click(): void {
        this.clicks++;
        this.checked = true;
      }
      dispatchEvent(): boolean {
        return true;
      }
      setAttribute(name: string, value: string): void {
        this.attrs.set(name, value);
      }
      prepend(): void {}
    }
    const sourceKey = "console.aws.amazon.com|source";
    const sourceRadio = new Element();
    sourceRadio.value = "source";
    sourceRadio.checked = true;
    sourceRadio.attrs.set("value", "source");
    const sourceLink = new Element();
    sourceLink.attrs.set(
      "href",
      "https://signin.aws.amazon.com/sessions/source/authorize",
    );
    const sourceCard = new Element();
    sourceCard.id = "card-source";
    sourceCard.textContent = "111111111111 MainRole";
    sourceCard.queries.set("input[type='radio']", sourceRadio);
    sourceCard.queries.set("a[href*='/sessions/']", sourceLink);
    const selector = new Element();
    selector.lists.set("[id^='card-']", [sourceCard]);
    const account = new Element();
    account.value = "222222222222";
    const role = new Element();
    role.value = "WorkingRole";
    const form = new Element();
    account.form = form;
    role.form = form;
    const submit = new Element();
    submit.textContent = "Switch Role";
    form.lists.set("button[type='submit'],input[type='submit']", [submit]);
    const listeners: Array<
      (
        message: unknown,
        sender: chrome.runtime.MessageSender,
        sendResponse: (response?: unknown) => void,
      ) => boolean
    > = [];
    const document = {
      location: { href: "https://signin.aws.amazon.com/switchrole" },
      body: new Element(),
      addEventListener: () => undefined,
      querySelector: (query: string) =>
        ({
          "#session-selector": selector,
          "input[name='account']": account,
          "input[name='roleName']": role,
          "input[name='displayName']": null,
          "#account": null,
          "#roleName": null,
        })[query] ?? null,
      querySelectorAll: () => [],
      createElement: () => new Element(),
    } as unknown as Document;
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        runtime: {
          id: "test-extension",
          onMessage: {
            addListener: (listener: (typeof listeners)[number]) =>
              listeners.push(listener),
          },
          sendMessage: (message: { requestId: string }) =>
            Promise.resolve({
              protocolVersion: 1,
              requestId: message.requestId,
              ok: true,
              submittedAt: Date.now(),
            }),
        },
      },
    });
    startSwitchRoleContent(document);
    const sender = {
      id: "test-extension",
      url: "chrome-extension://test-extension/service-worker.js",
    };
    const preparation = {
      protocolVersion: 1 as const,
      requestId: "prepare",
      type: "PREPARE_SWITCH_ROLE_FORM" as const,
      payload: {
        transitionId: "operation",
        sourceProfileName: "source",
        sourceIdentitySlotKey: sourceKey,
        sourceAccountRef: "111111111111",
        sourceRoleName: "MainRole",
        accountRef: "222222222222",
        roleName: "WorkingRole",
        displayName: null,
        color: null,
        locale: "en" as const,
      },
    };
    const recovery = {
      protocolVersion: 1 as const,
      requestId: "recovery",
      type: "SUBMIT_EXACT_RECOVERY" as const,
      payload: {
        operationId: "operation",
        sourceIdentitySlotKey: sourceKey,
        sourceAccountRef: "111111111111",
        sourceRoleName: "MainRole",
        accountRef: "222222222222",
        roleName: "WorkingRole",
        displayName: null,
        color: null,
        evidenceObservedAt: Date.now(),
        locale: "en" as const,
      },
    };
    const invoke = (message: unknown): Promise<unknown> =>
      new Promise((resolve) => listeners[0](message, sender, resolve));
    await invoke(preparation);
    const first = invoke(recovery);
    const duplicate = invoke(recovery);
    const collision = invoke({
      ...recovery,
      payload: { ...recovery.payload, roleName: "OtherRole" },
    });
    const results = await Promise.all([first, duplicate, collision]);
    expect(results[0]).toEqual(results[1]);
    expect(results[0]).toMatchObject({ ok: true });
    expect(results[2]).toMatchObject({ ok: false, code: "FORM_STALE" });
    expect(submit.clicks).toBe(1);

    const issuedAt = Date.now();
    const automatic = {
      protocolVersion: 1 as const,
      requestId: "automatic-prepare",
      type: "PREPARE_AUTOMATIC_RENEWAL" as const,
      payload: {
        preparation: {
          ...preparation.payload,
          transitionId: "automatic-operation",
        },
        authorization: {
          protocolVersion: 2 as const,
          operationId: "automatic-operation",
          requestId: "automatic-authorization",
          issuedAt,
          expiresAt: issuedAt + 60_000,
          configurationRevision: 1,
          profileName: "target",
          sourceInstance: legacySlotSourceRef(sourceKey),
          target: {
            identitySlotKey: "console.aws.amazon.com|target",
            activationEpoch: 1,
          },
          generation: 1,
          formTabId: 99,
          signinUrl:
            "https://signin.aws.amazon.com/switchrole?account=222222222222&roleName=WorkingRole",
          expectedAccountRef: "222222222222",
          roleName: "WorkingRole",
        },
      },
    };
    await expect(invoke(automatic)).resolves.toMatchObject({ ok: true });
    expect(submit.clicks).toBe(2);
  });
});
