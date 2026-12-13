import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createScriptAiMessagePanel } from "../src/application/script-ai-message-panel";
import type { AssistantEvent } from "../src/application/assistant-event";
import type { AgentSessionState } from "../src/application/script-agent-session";
import { providerCopy } from "../src/application/provider-ui";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const flush = (): Promise<void> =>
  new Promise((resolve) => setImmediate(resolve));

describe("The agent controls in the AI message panel", () => {
  beforeEach(installFakeDocument);
  afterEach(removeFakeDocument);

  const make = (
    overrides: Partial<Parameters<typeof createScriptAiMessagePanel>[0]> = {},
  ) => {
    const starts: Array<string | null> = [];
    let stops = 0;
    let resumes = 0;
    const adopted: Array<[string, string]> = [];
    let editor = "const a = 1;\nconst b = 2;\n";
    let manualEditor = "[profile a]\n";
    let refuse: string | null = null;
    const panel = createScriptAiMessagePanel({
      locale: "en",
      build: async () => "message",
      writeText: async () => undefined,
      agent: {
        start: async (target) => {
          starts.push(target);
        },
        stop: () => {
          stops += 1;
        },
        resume: () => {
          resumes += 1;
        },
      },
      adopters: {
        manualIni: async (text) => {
          adopted.push(["manualIni", text]);
          return refuse === null ? { ok: true } : { ok: false, reason: refuse };
        },
        settings: async (text) => {
          adopted.push(["settings", text]);
          return { ok: true };
        },
        providers: async (text) => {
          adopted.push(["providers", text]);
          return { ok: true };
        },
        script: async (text) => {
          adopted.push(["script", text]);
          return { ok: true };
        },
      },
      current: {
        manualIni: () => manualEditor,
        script: () => editor,
      },
      ...overrides,
    });
    const element = panel.element as unknown as FakeElement;
    const find = (id: string): FakeElement => {
      const walk = (node: FakeElement): FakeElement | undefined =>
        node.id === id
          ? node
          : node.children.map(walk).find((found) => found !== undefined);
      return walk(element)!;
    };
    return {
      panel,
      element,
      find,
      starts,
      adopted,
      stops: () => stops,
      resumes: () => resumes,
      setEditor: (text: string) => {
        editor = text;
      },
      setManualEditor: (text: string) => {
        manualEditor = text;
      },
      refuseManual: (reason: string) => {
        refuse = reason;
      },
    };
  };

  const script = (source: string) => ({
    proposal: { script: source },
    delta: null,
  });

  it("starts the agent with no input and no target until the screen sets one", async () => {
    const { find, panel, starts } = make();

    find("assistant-agent").dispatch("click");
    await flush();
    panel.setTarget("script");
    find("assistant-agent").dispatch("click");
    await flush();

    expect(starts).toEqual([null, "script"]);
  });

  it("has no request textarea", () => {
    const { element } = make();
    const textareas: string[] = [];
    const walk = (node: FakeElement): void => {
      if (node.tagName === "textarea") textareas.push(node.tagName);
      node.children.forEach(walk);
    };
    walk(element);

    expect(textareas).toEqual([]);
  });

  it("reports a failed agent copy and re-enables the button", async () => {
    const starts: Array<string | null> = [];
    const { find } = make({
      agent: {
        start: async (target) => {
          starts.push(target);
          throw new Error("clipboard denied");
        },
        stop: () => undefined,
        resume: () => undefined,
      },
    });

    find("assistant-agent").dispatch("click");
    await flush();

    expect(starts).toEqual([null]);
    expect(find("assistant-agent-status").textContent).toBe(
      "The request could not be copied, so no agent is waiting.",
    );
    expect(find("assistant-agent").disabled).toBe(false);
  });

  it("keeps the stop button off until a session runs, and follows its states", () => {
    const { find, panel, stops } = make();
    const stop = find("assistant-stop");
    expect(stop.disabled).toBe(true);

    const states: AgentSessionState[] = [
      { phase: "waiting" },
      { phase: "connected", lastKind: "context" },
      { phase: "ended", reason: "stopped", lastKind: "context" },
    ];
    panel.setAgentState(states[0]);
    expect(stop.disabled).toBe(false);
    expect(find("assistant-agent-status").textContent).toContain("Waiting:");

    panel.setAgentState(states[1]);
    expect(find("assistant-agent-status").textContent).toBe(
      "Connected. Last request: reading the context.",
    );

    panel.setAgentState(states[2]);
    expect(stop.disabled).toBe(true);
    expect(find("assistant-agent-status").textContent).toBe("Stopped.");

    panel.setAgentState({ phase: "waiting" });
    stop.dispatch("click");
    expect(stops()).toBe(1);
  });

  it("reports an expired and a replaced session in words", () => {
    const { find, panel } = make();

    panel.setAgentState({
      phase: "ended",
      reason: "expired",
      lastKind: "preview",
    });
    expect(find("assistant-agent-status").textContent).toBe(
      'Ended after 30 minutes without activity. Press "Resume listening" to continue.',
    );

    panel.setAgentState({
      phase: "ended",
      reason: "replaced",
      lastKind: null,
    });
    expect(find("assistant-agent-status").textContent).toBe(
      "Replaced by a new request.",
    );
  });

  it("offers Resume listening only after an expired, stopped or reloaded session, and resumes without starting", async () => {
    const { find, panel, resumes, starts } = make();
    const resume = find("assistant-resume");
    expect(resume.hidden).toBe(true);

    const hidden: AgentSessionState[] = [
      { phase: "waiting" },
      { phase: "connected", lastKind: "context" },
      { phase: "idle", lastKind: "context" },
      { phase: "refused" },
      { phase: "ended", reason: "replaced", lastKind: null },
    ];
    for (const state of hidden) {
      panel.setAgentState(state);
      expect(resume.hidden).toBe(true);
    }

    panel.setAgentState({
      phase: "ended",
      reason: "expired",
      lastKind: "preview",
    });
    expect(resume.hidden).toBe(false);
    panel.setAgentState({ phase: "ended", reason: "stopped", lastKind: null });
    expect(resume.hidden).toBe(false);
    panel.setAgentState({ phase: "ended", reason: "reloaded", lastKind: null });
    expect(resume.hidden).toBe(false);

    resume.dispatch("click");
    await flush();
    expect(resumes()).toBe(1);
    expect(starts).toEqual([]);
  });

  it("shows the idle note with stop still enabled, and the resumed note after a resume", () => {
    const { find, panel } = make();

    panel.setAgentState({ phase: "idle", lastKind: "context" });
    expect(find("assistant-agent-status").textContent).toBe(
      "Lost the connection to the bridge (serve). Ask the AI to check that serve is running and to start it again if it stopped.",
    );
    expect(find("assistant-resume").hidden).toBe(true);
    expect(find("assistant-stop").disabled).toBe(false);

    panel.setAgentState({ phase: "waiting", resumed: true });
    expect(find("assistant-agent-status").textContent).toBe("Listening again.");
  });

  it("reports the values checkbox to the agent path", () => {
    const { find, panel } = make();
    expect(panel.includeValues()).toBe(false);

    find("assistant-values").checked = true;
    expect(panel.includeValues()).toBe(true);
  });

  it("shows only the changed lines of each proposed item against its editor", () => {
    const { find, panel } = make();

    panel.showProposal({
      proposal: {
        manualIni: "[profile a]\n[profile b]\n",
        script: "const a = 1;\nconst b = 3;\nconst c = 4;\n",
      },
      delta: null,
    });

    expect(find("assistant-pending").hidden).toBe(false);
    expect(find("assistant-pending").getAttribute("aria-labelledby")).toBe(
      "assistant-pending-title",
    );
    expect(find("assistant-diff-script").textContent).toBe(
      "- const b = 2;\n+ const b = 3;\n+ const c = 4;",
    );
    expect(find("assistant-diff-manual-ini").textContent).toBe("+ [profile b]");
    expect(find("assistant-adopt-all").hidden).toBe(false);
  });

  it("hides the item that was not proposed and the adopt-both button", () => {
    const { find, panel } = make();

    panel.showProposal(script("const a = 9;\n"));

    expect(find("assistant-pending-manual-ini").hidden).toBe(true);
    expect(find("assistant-adopt-manual-ini").hidden).toBe(true);
    expect(find("assistant-adopt-all").hidden).toBe(true);
    expect(find("assistant-adopt-script").hidden).toBe(false);
  });

  it("says so when the proposal is what the editor already holds", () => {
    const { find, panel } = make();

    panel.showProposal(script("const a = 1;\nconst b = 2;\n"));

    expect(find("assistant-diff-script").textContent).toBe(
      "Same as the editor.",
    );
  });

  it("recomputes the difference when the editor changes", () => {
    const { find, panel, setEditor } = make();
    panel.showProposal(script("const a = 1;\nconst b = 3;\n"));
    expect(find("assistant-diff-script").textContent).toBe(
      "- const b = 2;\n+ const b = 3;",
    );

    setEditor("const a = 1;\nconst b = 3;\n");
    panel.refreshProposal();

    expect(find("assistant-diff-script").textContent).toBe(
      "Same as the editor.",
    );
  });

  it("shows how the effective configuration changes, with names, or says it could not", () => {
    const { find, panel } = make();

    panel.showProposal({
      proposal: { script: "x" },
      delta: {
        before: { profileCount: 2, usableCount: 1 },
        after: { profileCount: 2, usableCount: 2 },
        added: ["new-one"],
        removed: ["old-one"],
        changed: [{ profileName: "kept", keys: ["color", "usable"] }],
      },
    });
    expect(find("assistant-effective").textContent).toBe(
      "Profiles 2 → 2 (usable 1 → 2)\n+ new-one\n- old-one\n~ kept: color, usable",
    );

    panel.showProposal(script("x"));
    expect(find("assistant-effective").textContent).toBe(
      "The change could not be worked out.",
    );
  });

  it("adopts one item through its adopter and keeps the other pending", async () => {
    const { find, panel, adopted } = make();
    panel.showProposal({
      proposal: {
        manualIni: "[profile m]\n",
        script: "const a = 9;\n",
      },
      delta: null,
    });

    find("assistant-adopt-script").dispatch("click");
    await flush();

    expect(adopted).toEqual([["script", "const a = 9;\n"]]);
    expect(find("assistant-pending").hidden).toBe(false);
    expect(find("assistant-pending-script").hidden).toBe(true);
    expect(find("assistant-adopt-status").textContent).toBe("Script adopted.");
  });

  it("closes the box once everything is adopted and reports it below", async () => {
    const { find, panel, adopted } = make();
    panel.showProposal({
      proposal: {
        manualIni: "[profile m]\n",
        script: "const a = 9;\n",
      },
      delta: null,
    });

    find("assistant-adopt-all").dispatch("click");
    await flush();

    expect(adopted.map(([item]) => item)).toEqual(["manualIni", "script"]);
    expect(find("assistant-pending").hidden).toBe(true);
    expect(find("assistant-status").textContent).toBe(
      "Manual configuration adopted. Script adopted.",
    );
  });

  it("keeps a refused item pending with the reason and skips the script", async () => {
    const { find, panel, adopted, refuseManual } = make();
    refuseManual("NO_USABLE_PROFILE: none");
    panel.showProposal({
      proposal: {
        manualIni: "[profile m]\n",
        script: "const a = 9;\n",
      },
      delta: null,
    });

    find("assistant-adopt-all").dispatch("click");
    await flush();

    expect(adopted).toEqual([["manualIni", "[profile m]\n"]]);
    expect(find("assistant-pending").hidden).toBe(false);
    expect(find("assistant-adopt-status").textContent).toBe(
      "Manual configuration was not adopted: NO_USABLE_PROFILE: none Script was not adopted, because the manual configuration could not be.",
    );
    expect(find("assistant-adopt-status").getAttribute("role")).toBe("alert");
  });

  it("discards every item without adopting", () => {
    const { find, panel, adopted } = make();
    panel.showProposal({
      proposal: {
        manualIni: "[profile m]\n",
        script: "const a = 9;\n",
      },
      delta: null,
    });

    find("assistant-discard").dispatch("click");

    expect(adopted).toEqual([]);
    expect(find("assistant-pending").hidden).toBe(true);
  });

  it("lets a newer proposal replace the one still pending", async () => {
    const { find, panel, adopted } = make();
    panel.showProposal(script("const a = 5;\n"));
    panel.showProposal(script("const a = 6;\n"));

    expect(find("assistant-diff-script").textContent).toContain(
      "+ const a = 6;",
    );
    expect(find("assistant-diff-script").textContent).not.toContain("a = 5");
    find("assistant-adopt-script").dispatch("click");
    await flush();
    expect(adopted).toEqual([["script", "const a = 6;\n"]]);
  });

  it("names the target of the request only when one was given", () => {
    const { find, panel } = make();
    expect(find("assistant-target").hidden).toBe(true);

    panel.setTarget("script");

    expect(find("assistant-target").hidden).toBe(false);
    expect(find("assistant-target").textContent).toBe("Request about: Script");
  });

  it("shows the settings as changed fields and the providers as added, removed and changed lines", () => {
    const { find, panel } = make();

    panel.showProposal({
      proposal: { settings: "{}", providers: "[]" },
      delta: null,
      settings: {
        ok: true,
        patch: { renewBeforeMinutes: 5 },
        next: {} as never,
        changed: [{ field: "renewBeforeMinutes", before: 10, after: 5 }],
      },
      providers: {
        ok: true,
        providers: [],
        added: [{ id: "s3-new00001", name: "New" }],
        removed: [{ id: "s3-old00001", name: "Old" }],
        changed: [
          {
            id: "s3-cur00001",
            name: "Cur",
            changes: [{ field: "enabled", before: false, after: true }],
          },
        ],
      },
    });

    expect(find("assistant-pending-settings").hidden).toBe(false);
    expect(find("assistant-diff-settings").textContent).toBe(
      "~ renewBeforeMinutes: 10 → 5",
    );
    expect(find("assistant-diff-providers").textContent).toBe(
      "+ New (s3-new00001)\n- Old (s3-old00001)\n~ Cur (s3-cur00001)\n    enabled: false → true\nThe effective configuration does not change until the providers are fetched again after adoption. Adopting does not fetch.",
    );
    expect(find("assistant-pending-manual-ini").hidden).toBe(true);
  });

  it("says why a settings or providers proposal cannot be shown", () => {
    const { find, panel } = make();

    panel.showProposal({
      proposal: { settings: "{}", providers: "[]" },
      delta: null,
      settings: { ok: false, code: "SETTINGS_INVALID" },
      providers: { ok: false, code: "PROVIDERS_UNAVAILABLE" },
    });

    expect(find("assistant-diff-settings").textContent).toBe(
      "Did not pass the checks: SETTINGS_INVALID",
    );
    expect(find("assistant-diff-providers").textContent).toBe(
      "Did not pass the checks: PROVIDERS_UNAVAILABLE",
    );
  });

  it("asks the access gate before the providers are adopted, and keeps them pending when it refuses", async () => {
    const { find, panel, adopted } = make({
      gates: {
        providers: async () => ({ ok: false, reason: "PERMISSION_DENIED" }),
      },
    });
    panel.showProposal({
      proposal: { providers: "[]", settings: "{}" },
      delta: null,
      settings: { ok: true, patch: {}, next: {} as never, changed: [] },
      providers: {
        ok: true,
        providers: [],
        added: [],
        removed: [],
        changed: [],
      },
    });

    find("assistant-adopt-providers").dispatch("click");
    await flush();

    expect(adopted).toEqual([]);
    expect(find("assistant-pending-providers").hidden).toBe(false);
    expect(find("assistant-adopt-status").textContent).toBe(
      "Providers was not adopted: PERMISSION_DENIED",
    );
  });

  it("adopts the providers through the gate when it is granted", async () => {
    const granted: string[] = [];
    const { find, panel, adopted } = make({
      gates: {
        providers: async (text) => {
          granted.push(text);
          return { ok: true };
        },
      },
    });
    panel.showProposal({
      proposal: { providers: "[]" },
      delta: null,
      providers: {
        ok: true,
        providers: [],
        added: [],
        removed: [],
        changed: [],
      },
    });

    find("assistant-adopt-providers").dispatch("click");
    await flush();

    expect(granted).toEqual(["[]"]);
    expect(adopted).toEqual([["providers", "[]"]]);
    expect(find("assistant-pending").hidden).toBe(true);
  });

  describe("events and adoption by the agent", () => {
    const eventsOf = () => {
      const events: AssistantEvent[] = [];
      return { events, onEvent: (event: AssistantEvent) => events.push(event) };
    };
    const granted = async () => ({ ok: true }) as const;

    it("emits one adoption event per item when the user adopts, with the reason of a failure", async () => {
      const { events, onEvent } = eventsOf();
      const { find, panel, refuseManual } = make({ onEvent });
      refuseManual("INI_INVALID: nope");
      panel.showProposal({
        proposal: { manualIni: "[profile m]\n", script: "const a;" },
        delta: null,
      });

      find("assistant-adopt-all").dispatch("click");
      await flush();

      expect(events).toEqual([
        {
          type: "adoption",
          item: "manualIni",
          status: "failed",
          reason: "INI_INVALID: nope",
          source: "user",
        },
        {
          type: "adoption",
          item: "script",
          status: "skipped",
          source: "user",
        },
      ]);
    });

    it("emits an adopted event for an item adopted by itself", async () => {
      const { events, onEvent } = eventsOf();
      const { find, panel } = make({ onEvent });
      panel.showProposal(script("const a = 9;\n"));

      find("assistant-adopt-script").dispatch("click");
      await flush();

      expect(events).toEqual([
        {
          type: "adoption",
          item: "script",
          status: "adopted",
          source: "user",
        },
      ]);
    });

    it("emits a discarded event naming the items, and none when nothing is pending", () => {
      const { events, onEvent } = eventsOf();
      const { find, panel } = make({ onEvent });
      panel.showProposal({
        proposal: { manualIni: "[profile m]\n", script: "const a;" },
        delta: null,
      });

      find("assistant-discard").dispatch("click");
      find("assistant-discard").dispatch("click");

      expect(events).toEqual([
        { type: "discarded", items: ["manualIni", "script"] },
      ]);
    });

    it("emits a discarded event for the items a newer proposal replaces, and none for the first one", () => {
      const { events, onEvent } = eventsOf();
      const { panel } = make({ onEvent });
      panel.showProposal({
        proposal: { manualIni: "[profile m]\n", script: "const a;" },
        delta: null,
      });

      expect(events).toEqual([]);
      panel.showProposal({ proposal: { settings: "{}" }, delta: null });

      expect(events).toEqual([
        { type: "discarded", items: ["manualIni", "script"] },
      ]);
    });

    it("leaves out an item adopted before the proposal was replaced", async () => {
      const { events, onEvent } = eventsOf();
      const { find, panel } = make({ onEvent });
      panel.showProposal({
        proposal: { manualIni: "[profile m]\n", script: "const a;" },
        delta: null,
      });
      find("assistant-adopt-script").dispatch("click");
      await flush();
      panel.showProposal(script("const a = 9;\n"));

      expect(events).toEqual([
        {
          type: "adoption",
          item: "script",
          status: "adopted",
          source: "user",
        },
        { type: "discarded", items: ["manualIni"] },
      ]);
    });

    it("emits the discarded event of a replaced pending proposal before the agent's adoption events", async () => {
      const { events, onEvent } = eventsOf();
      const { find, panel } = make({ onEvent });
      find("assistant-delegate").checked = true;
      panel.showProposal({
        proposal: { manualIni: "[profile m]\n" },
        delta: null,
      });

      await panel.applyByAgent({ proposal: { settings: "{}" }, delta: null });

      expect(events).toEqual([
        { type: "discarded", items: ["manualIni"] },
        { type: "adoption", item: "settings", status: "adopted", source: "ai" },
      ]);
    });

    it("holds an item the gate says needs confirmation: not failed, kept pending, and announced", async () => {
      const { events, onEvent } = eventsOf();
      const { find, panel, adopted } = make({
        onEvent,
        agentGates: {
          providers: async () => ({
            ok: false,
            reason: "CONFIRMATION_REQUIRED",
          }),
        },
      });
      find("assistant-delegate").checked = true;

      const reply = await panel.applyByAgent({
        proposal: { providers: "[]", settings: "{}" },
        delta: null,
      });

      const copy = providerCopy("en");
      expect(adopted).toEqual([["settings", "{}"]]);
      expect(reply).toEqual({
        kind: "apply",
        ok: true,
        outcomes: {
          settings: { status: "adopted" },
          providers: { status: "needs-confirmation" },
        },
        pending: ["providers"],
      });
      expect(events).toEqual([
        { type: "adoption", item: "settings", status: "adopted", source: "ai" },
        { type: "confirmation-needed", item: "providers" },
      ]);
      expect(find("assistant-adopt-status").textContent).toContain(
        copy.aiAdoptNeedsConfirmation(copy.aiProposalItems.providers),
      );
      expect(find("assistant-pending-providers").hidden).toBe(false);
    });

    it("holds an item the adopter says needs confirmation, instead of reporting a failure", async () => {
      const { events, onEvent } = eventsOf();
      const { find, panel } = make({
        onEvent,
        agentAdopters: {
          providers: async () => ({
            ok: false,
            reason: "CONFIRMATION_REQUIRED",
          }),
        },
      });
      find("assistant-delegate").checked = true;

      const reply = await panel.applyByAgent({
        proposal: { providers: "[]" },
        delta: null,
      });

      expect(reply).toEqual({
        kind: "apply",
        ok: true,
        outcomes: { providers: { status: "needs-confirmation" } },
        pending: ["providers"],
      });
      expect(events).toEqual([
        { type: "confirmation-needed", item: "providers" },
      ]);
    });

    it("leaves apply as a pending proposal until the user turned the toggle on, and adopts nothing", async () => {
      const { events, onEvent } = eventsOf();
      const { find, panel, adopted } = make({ onEvent });

      const reply = await panel.applyByAgent(script("const a = 9;\n"));

      expect(reply).toEqual({
        kind: "apply",
        ok: true,
        outcomes: { script: { status: "needs-confirmation" } },
        pending: ["script"],
      });
      expect(adopted).toEqual([]);
      expect(events).toEqual([]);
      expect(find("assistant-pending").hidden).toBe(false);
      expect(find("assistant-adopt-script").hidden).toBe(false);
    });

    it("adopts through the same path when allowed, with outcomes, events and a status line", async () => {
      const { events, onEvent } = eventsOf();
      const { find, panel, adopted } = make({ onEvent });
      find("assistant-delegate").checked = true;

      const reply = await panel.applyByAgent({
        proposal: { settings: "{}", script: "const a = 9;\n" },
        delta: null,
      });

      expect(adopted).toEqual([
        ["settings", "{}"],
        ["script", "const a = 9;\n"],
      ]);
      expect(reply).toEqual({
        kind: "apply",
        ok: true,
        outcomes: {
          settings: { status: "adopted" },
          script: { status: "adopted" },
        },
        pending: [],
      });
      expect(events.map((event) => [event.type, event])).toEqual([
        [
          "adoption",
          {
            type: "adoption",
            item: "settings",
            status: "adopted",
            source: "ai",
          },
        ],
        [
          "adoption",
          {
            type: "adoption",
            item: "script",
            status: "adopted",
            source: "ai",
          },
        ],
      ]);
      expect(find("assistant-status").textContent).toContain("Done by the AI");
      expect(find("assistant-pending").hidden).toBe(true);
    });

    it("keeps the same order and skipping as the user's adoption when the manual configuration fails", async () => {
      const { find, panel, adopted, refuseManual } = make();
      find("assistant-delegate").checked = true;
      refuseManual("INI_INVALID");

      const reply = await panel.applyByAgent({
        proposal: { manualIni: "[profile m]\n", script: "const a;" },
        delta: null,
      });

      expect(adopted).toEqual([["manualIni", "[profile m]\n"]]);
      expect(reply).toMatchObject({
        ok: true,
        outcomes: {
          manualIni: { status: "failed", reason: "INI_INVALID" },
          script: { status: "skipped" },
        },
        pending: ["manualIni", "script"],
      });
    });

    it("does not adopt a provider item that lacks a granted permission, keeps it pending and says so in an event", async () => {
      const { events, onEvent } = eventsOf();
      const requested: string[] = [];
      const { find, panel, adopted } = make({
        onEvent,
        gates: {
          providers: async (text) => {
            requested.push(text);
            return { ok: true };
          },
        },
        agentGates: {
          providers: async () => ({ ok: false, reason: "PERMISSION_REQUIRED" }),
        },
      });
      find("assistant-delegate").checked = true;

      const reply = await panel.applyByAgent({
        proposal: { providers: "[]", settings: "{}" },
        delta: null,
      });

      expect(adopted).toEqual([["settings", "{}"]]);
      expect(requested).toEqual([]);
      expect(reply).toEqual({
        kind: "apply",
        ok: true,
        outcomes: {
          settings: { status: "adopted" },
          providers: { status: "needs-permission" },
        },
        pending: ["providers"],
      });
      expect(events).toContainEqual({
        type: "permission-needed",
        item: "providers",
      });
      expect(find("assistant-pending-providers").hidden).toBe(false);
    });

    it("adopts a provider item whose permission is already granted, without asking for it", async () => {
      const { find, panel, adopted } = make({
        agentGates: { providers: granted },
        gates: {
          providers: async () => {
            throw new Error("must not request");
          },
        },
      });
      find("assistant-delegate").checked = true;

      const reply = await panel.applyByAgent({
        proposal: { providers: "[]" },
        delta: null,
      });

      expect(adopted).toEqual([["providers", "[]"]]);
      expect(reply).toMatchObject({
        ok: true,
        outcomes: { providers: { status: "adopted" } },
      });
    });

    it("lets a provider plan failure through to the adopter instead of holding it", async () => {
      const { find, panel } = make({
        agentGates: {
          providers: async () => ({ ok: false, reason: "PROVIDERS_INVALID" }),
        },
      });
      find("assistant-delegate").checked = true;

      const reply = await panel.applyByAgent({
        proposal: { providers: "[]" },
        delta: null,
      });

      expect(reply).toMatchObject({
        outcomes: { providers: { status: "adopted" } },
      });
    });

    it("keeps the toggle the user set before starting a connection", async () => {
      const { find, panel } = make();
      const toggle = find("assistant-delegate");

      toggle.checked = true;
      find("assistant-agent").dispatch("click");
      await flush();
      expect(toggle.checked).toBe(true);

      panel.setAgentState({
        phase: "ended",
        reason: "expired",
        lastKind: null,
      });
      toggle.checked = false;
      find("assistant-agent").dispatch("click");
      await flush();
      expect(toggle.checked).toBe(false);
    });

    it("turns the toggle off when the session ends", () => {
      const { find, panel } = make();
      const toggle = find("assistant-delegate");

      toggle.checked = true;
      panel.setAgentState({
        phase: "ended",
        reason: "expired",
        lastKind: null,
      });
      expect(toggle.checked).toBe(false);
    });

    it("is off by default and shows a label", () => {
      const { find } = make();

      expect(find("assistant-delegate").checked).toBeFalsy();
      expect(find("assistant-delegate-note").textContent).toContain(
        "not saved",
      );
    });

    it("shows what the AI did in the status line", () => {
      const { find, panel } = make();

      panel.noteAgentActivity("fetched");

      expect(find("assistant-status").textContent).toBe(
        "Done by the AI: fetched",
      );
    });
  });

  describe("delegation, redaction and the adoption-time permission check", () => {
    it("unchecks the toggle when delegation is revoked after a lost connection", () => {
      const { find, panel } = make();
      find("assistant-delegate").checked = true;

      panel.revokeDelegation();

      expect(find("assistant-delegate").checked).toBe(false);
    });

    it("adopts nothing from apply after delegation was revoked", async () => {
      const { find, panel, adopted } = make();
      find("assistant-delegate").checked = true;
      panel.revokeDelegation();

      expect(await panel.applyByAgent(script("const a;"))).toMatchObject({
        ok: true,
        outcomes: { script: { status: "needs-confirmation" } },
      });
      expect(adopted).toEqual([]);
    });

    it("cuts the reason in the apply reply to a code while values are off, and keeps it while they are on", async () => {
      const { find, panel, refuseManual } = make();
      find("assistant-delegate").checked = true;
      refuseManual("Configuration was rejected.");
      const proposal = {
        proposal: { manualIni: "[profile m]\n" },
        delta: null,
      };

      const off = await panel.applyByAgent(proposal);
      expect(off).toMatchObject({
        outcomes: {
          manualIni: { status: "failed", reason: "ADOPTION_FAILED" },
        },
      });

      find("assistant-values").checked = true;
      refuseManual("INI_INVALID: [profile example-bucket]");
      const on = await panel.applyByAgent(proposal);
      expect(on).toMatchObject({
        outcomes: {
          manualIni: {
            status: "failed",
            reason: "INI_INVALID: [profile example-bucket]",
          },
        },
      });
    });

    it("uses the agent's own providers adopter and holds the item when it reports a missing permission", async () => {
      const { events, onEvent } = (() => {
        const list: AssistantEvent[] = [];
        return { events: list, onEvent: (e: AssistantEvent) => list.push(e) };
      })();
      const { find, panel, adopted } = make({
        onEvent,
        agentAdopters: {
          providers: async () => ({ ok: false, reason: "PERMISSION_REQUIRED" }),
        },
      });
      find("assistant-delegate").checked = true;

      const reply = await panel.applyByAgent({
        proposal: { providers: "[]" },
        delta: null,
      });

      expect(adopted).toEqual([]);
      expect(reply).toEqual({
        kind: "apply",
        ok: true,
        outcomes: { providers: { status: "needs-permission" } },
        pending: ["providers"],
      });
      expect(events).toEqual([
        { type: "permission-needed", item: "providers" },
      ]);
      expect(find("assistant-pending-providers").hidden).toBe(false);
    });

    it("keeps the user's providers adopter for a click on the page", async () => {
      const { find, panel, adopted } = make({
        agentAdopters: {
          providers: async () => ({ ok: false, reason: "PERMISSION_REQUIRED" }),
        },
      });
      panel.showProposal({ proposal: { providers: "[]" }, delta: null });

      find("assistant-adopt-providers").dispatch("click");
      await flush();

      expect(adopted).toEqual([["providers", "[]"]]);
    });
  });
});

describe("The proposal-change signal of the AI message panel", () => {
  beforeEach(installFakeDocument);
  afterEach(removeFakeDocument);

  const make = () => {
    const changes: Array<"arrived" | "cleared"> = [];
    const panel = createScriptAiMessagePanel({
      locale: "en",
      build: async () => "message",
      writeText: async () => undefined,
      adopters: {
        manualIni: async () => ({ ok: true }),
        settings: async () => ({ ok: true }),
        providers: async () => ({ ok: true }),
        script: async () => ({ ok: true }),
      },
      onProposalChange: (change) => {
        changes.push(change);
      },
    });
    const element = panel.element as unknown as FakeElement;
    const find = (id: string): FakeElement => {
      const walk = (node: FakeElement): FakeElement | undefined =>
        node.id === id
          ? node
          : node.children.map(walk).find((found) => found !== undefined);
      return walk(element)!;
    };
    return { panel, find, changes };
  };

  const both = {
    proposal: {
      manualIni: "[profile m]\n",
      script: "const a = 9;\n",
    },
    delta: null,
  };

  it("reports arrived when a proposal is shown", () => {
    const { panel, changes } = make();

    panel.showProposal(both);

    expect(changes).toEqual(["arrived"]);
  });

  it("reports cleared once every item is adopted", async () => {
    const { find, panel, changes } = make();
    panel.showProposal(both);

    find("assistant-adopt-all").dispatch("click");
    await flush();

    expect(changes).toEqual(["arrived", "cleared"]);
  });

  it("does not report cleared while part of the proposal remains", async () => {
    const { find, panel, changes } = make();
    panel.showProposal(both);

    find("assistant-adopt-script").dispatch("click");
    await flush();

    expect(find("assistant-pending").hidden).toBe(false);
    expect(changes).toEqual(["arrived"]);
  });

  it("reports cleared when the proposal is discarded", () => {
    const { find, panel, changes } = make();
    panel.showProposal(both);

    find("assistant-discard").dispatch("click");

    expect(changes).toEqual(["arrived", "cleared"]);
  });

  it("does not report on unrelated re-renders", () => {
    const { panel, changes } = make();
    panel.showProposal(both);

    panel.refreshProposal();
    panel.setTarget("script");

    expect(changes).toEqual(["arrived"]);
  });
});

describe("The sign-in requests of the AI message panel", () => {
  beforeEach(installFakeDocument);
  afterEach(removeFakeDocument);

  const make = () => {
    const signIns: string[] = [];
    const changes: boolean[] = [];
    const panel = createScriptAiMessagePanel({
      locale: "en",
      build: async () => "message",
      writeText: async () => undefined,
      onSignIn: (providerId) => {
        signIns.push(providerId);
      },
      onRequestChange: (pending) => {
        changes.push(pending);
      },
    });
    const element = panel.element as unknown as FakeElement;
    const find = (id: string): FakeElement => {
      const walk = (node: FakeElement): FakeElement | undefined =>
        node.id === id
          ? node
          : node.children.map(walk).find((found) => found !== undefined);
      return walk(element)!;
    };
    const rows = (): FakeElement[] => find("assistant-sign-in").children;
    return { panel, find, rows, signIns, changes };
  };

  it("shows a row naming the provider with a sign-in button", () => {
    const { panel, find, rows, changes } = make();

    panel.requestSignIn({ providerId: "provider-1", name: "Example" });

    expect(find("assistant-sign-in").hidden).toBe(false);
    expect(rows()).toHaveLength(1);
    expect(rows()[0].children[0].textContent).toBe(
      'The AI is waiting for you to sign in to "Example" to fetch it again.',
    );
    expect(rows()[0].children[1].textContent).toBe("Sign in");
    expect(changes).toEqual([true]);
  });

  it("reports the provider when its sign-in button is clicked", () => {
    const { panel, rows, signIns } = make();
    panel.requestSignIn({ providerId: "provider-1", name: "Example" });

    rows()[0].children[1].dispatch("click");

    expect(signIns).toEqual(["provider-1"]);
  });

  it("shows one row per provider and does not repeat a provider", () => {
    const { panel, rows } = make();

    panel.requestSignIn({ providerId: "provider-1", name: "Example" });
    panel.requestSignIn({ providerId: "provider-1", name: "Example" });
    panel.requestSignIn({ providerId: "provider-2", name: "Other" });

    expect(rows()).toHaveLength(2);
  });

  it("clears only the row of the provider that was signed in", () => {
    const { panel, rows, changes } = make();
    panel.requestSignIn({ providerId: "provider-1", name: "Example" });
    panel.requestSignIn({ providerId: "provider-2", name: "Other" });

    panel.clearSignIn("provider-1");

    expect(rows()).toHaveLength(1);
    expect(rows()[0].children[0].textContent).toContain('"Other"');
    expect(changes).toEqual([true, true, true]);
  });

  it("hides the box and reports no pending request once the last row is cleared", () => {
    const { panel, find, changes } = make();
    panel.requestSignIn({ providerId: "provider-1", name: "Example" });

    panel.clearSignIn("provider-1");

    expect(find("assistant-sign-in").hidden).toBe(true);
    expect(changes).toEqual([true, false]);
  });

  it("clears every row when the connection is lost", () => {
    const { panel, find, changes } = make();
    panel.requestSignIn({ providerId: "provider-1", name: "Example" });
    panel.requestSignIn({ providerId: "provider-2", name: "Other" });

    panel.revokeDelegation();

    expect(find("assistant-sign-in").hidden).toBe(true);
    expect(changes).toEqual([true, true, false]);
  });

  it("clears every row when the agent session ends", () => {
    const { panel, find } = make();
    panel.requestSignIn({ providerId: "provider-1", name: "Example" });

    panel.setAgentState({ phase: "ended", reason: "stopped", lastKind: null });

    expect(find("assistant-sign-in").hidden).toBe(true);
  });
});
