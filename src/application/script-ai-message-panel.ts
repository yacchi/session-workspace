import {
  AGENT_SESSION_TTL_MS,
  type AssistantTarget,
} from "./script-agent-bridge";
import type { AgentSessionState } from "./script-agent-session";
import {
  adoptProposal,
  PROPOSAL_ITEMS,
  type AdoptionOutcomes,
  type AdoptResult,
  type AgentProposal,
  type EffectiveDelta,
  type ProposalAdopters,
  type ProposalGates,
  type ProposalItem,
  type ProvidersPlan,
  type SettingsPlan,
} from "./assistant-proposal";
import { redactAdoptionReason, type AssistantEvent } from "./assistant-event";
import { providerCopy } from "./provider-ui";
import type { Locale } from "../domain/locale";

export interface AssistantPendingProposal {
  proposal: AgentProposal;
  delta: EffectiveDelta | null;
  settings?: SettingsPlan | null;
  providers?: ProvidersPlan | null;
}

export interface ScriptAiMessagePanel {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  setTarget(target: AssistantTarget | null): void;
  copy(): Promise<void>;
  includeValues(): boolean;
  setAgentState(state: AgentSessionState): void;
  showProposal(pending: AssistantPendingProposal): void;
  applyByAgent(pending: AssistantPendingProposal): Promise<AgentApplyReply>;
  noteAgentActivity(message: string): void;
  revokeDelegation(): void;
  refreshProposal(): void;
  requestSignIn(request: { providerId: string; name: string }): void;
  clearSignIn(providerId: string): void;
}

interface SignInRequestView {
  row: HTMLDivElement;
  label: HTMLParagraphElement;
  button: HTMLButtonElement;
  name: string;
}

export type AgentApplyOutcome =
  | { status: "adopted" }
  | { status: "failed"; reason: string }
  | { status: "skipped" }
  | { status: "needs-permission" }
  | { status: "needs-confirmation" };

export type AgentApplyReply =
  | {
      kind: "apply";
      ok: false;
      code: "BUSY";
      note: string;
    }
  | {
      kind: "apply";
      ok: true;
      outcomes: Partial<Record<ProposalItem, AgentApplyOutcome>>;
      pending: ProposalItem[];
    };

const LARGE_DIFF_CELLS = 1_000_000;

const diffLines = (before: string, after: string): string[] => {
  const removedAll = before.split("\n");
  const addedAll = after.split("\n");
  let start = 0;
  while (
    start < removedAll.length &&
    start < addedAll.length &&
    removedAll[start] === addedAll[start]
  )
    start += 1;
  let endRemoved = removedAll.length;
  let endAdded = addedAll.length;
  while (
    endRemoved > start &&
    endAdded > start &&
    removedAll[endRemoved - 1] === addedAll[endAdded - 1]
  ) {
    endRemoved -= 1;
    endAdded -= 1;
  }
  const removed = removedAll.slice(start, endRemoved);
  const added = addedAll.slice(start, endAdded);
  if (removed.length * added.length > LARGE_DIFF_CELLS)
    return [
      ...removed.map((line) => `- ${line}`),
      ...added.map((line) => `+ ${line}`),
    ];
  const common: Uint32Array[] = Array.from(
    { length: removed.length + 1 },
    () => new Uint32Array(added.length + 1),
  );
  for (let i = removed.length - 1; i >= 0; i -= 1)
    for (let j = added.length - 1; j >= 0; j -= 1)
      common[i][j] =
        removed[i] === added[j]
          ? common[i + 1][j + 1] + 1
          : Math.max(common[i + 1][j], common[i][j + 1]);
  const lines: string[] = [];
  let i = 0;
  let j = 0;
  while (i < removed.length && j < added.length) {
    if (removed[i] === added[j]) {
      i += 1;
      j += 1;
    } else if (common[i + 1][j] >= common[i][j + 1]) {
      lines.push(`- ${removed[i]}`);
      i += 1;
    } else {
      lines.push(`+ ${added[j]}`);
      j += 1;
    }
  }
  while (i < removed.length) lines.push(`- ${removed[i++]}`);
  while (j < added.length) lines.push(`+ ${added[j++]}`);
  return lines;
};

const ITEM_ID: Record<ProposalItem, string> = {
  manualIni: "manual-ini",
  settings: "settings",
  providers: "providers",
  script: "script",
};

const PLAN_ITEMS: readonly ProposalItem[] = ["settings", "providers"];

const showValue = (value: unknown): string => JSON.stringify(value) ?? "null";

const statusLine = (id: string): HTMLParagraphElement => {
  const line = document.createElement("p");
  line.id = id;
  line.className = "options-status";
  line.setAttribute("role", "status");
  line.setAttribute("aria-live", "polite");
  return line;
};

const say = (line: HTMLElement, message: string, alert: boolean): void => {
  line.textContent = message;
  line.setAttribute("role", alert ? "alert" : "status");
};

export const createScriptAiMessagePanel = (options: {
  locale: Locale;
  build: (includeValues: boolean) => Promise<string>;
  writeText: (text: string) => Promise<void>;
  agent?: {
    start(target: AssistantTarget | null): Promise<void>;
    stop(): void;
    resume(): void;
  };
  adopters?: ProposalAdopters;
  gates?: Partial<Record<ProposalItem, (text: string) => Promise<AdoptResult>>>;
  current?: Partial<Record<ProposalItem, () => string>>;
  agentAdopters?: Partial<
    Record<ProposalItem, (text: string) => Promise<AdoptResult>>
  >;
  agentGates?: Partial<
    Record<ProposalItem, (text: string) => Promise<AdoptResult>>
  >;
  onEvent?: (event: AssistantEvent) => void;
  onProposalChange?: (change: "arrived" | "cleared") => void;
  onSignIn?: (providerId: string) => void;
  onRequestChange?: (pending: boolean) => void;
}): ScriptAiMessagePanel => {
  let locale = options.locale;
  const text = () => providerCopy(locale);
  let agentState: AgentSessionState | null = null;
  let target: AssistantTarget | null = null;
  let pending: AssistantPendingProposal | null = null;
  let adopting = false;

  const element = document.createElement("section");
  element.id = "options-assistant";
  element.className = "options-section";
  element.setAttribute("aria-labelledby", "options-assistant-title");

  const title = document.createElement("h2");
  title.id = "options-assistant-title";
  const help = document.createElement("p");
  help.className = "field-help";
  const targetLine = document.createElement("p");
  targetLine.id = "assistant-target";
  targetLine.className = "assistant-target";
  targetLine.hidden = true;

  const valuesLabel = document.createElement("label");
  valuesLabel.className = "assistant-values";
  const values = document.createElement("input");
  values.id = "assistant-values";
  values.type = "checkbox";
  const valuesCaption = document.createElement("span");
  valuesLabel.append(values, valuesCaption);
  const delegateLabel = document.createElement("label");
  delegateLabel.className = "assistant-values";
  const delegate = document.createElement("input");
  delegate.id = "assistant-delegate";
  delegate.type = "checkbox";
  const delegateCaption = document.createElement("span");
  delegateLabel.append(delegate, delegateCaption);
  const delegateNote = document.createElement("p");
  delegateNote.id = "assistant-delegate-note";
  delegateNote.className = "field-help";
  delegate.setAttribute("aria-describedby", delegateNote.id);
  const valuesNote = document.createElement("p");
  valuesNote.id = "assistant-values-note";
  valuesNote.className = "field-help";
  values.setAttribute("aria-describedby", valuesNote.id);

  const actions = document.createElement("div");
  actions.className = "options-actions";
  const agentButton = document.createElement("button");
  agentButton.id = "assistant-agent";
  agentButton.type = "button";
  agentButton.className = "assistant-primary";
  const resumeButton = document.createElement("button");
  resumeButton.id = "assistant-resume";
  resumeButton.type = "button";
  resumeButton.hidden = true;
  const copyButton = document.createElement("button");
  copyButton.id = "assistant-copy";
  copyButton.type = "button";
  const stopButton = document.createElement("button");
  stopButton.id = "assistant-stop";
  stopButton.type = "button";
  stopButton.disabled = true;
  actions.append(agentButton, resumeButton, copyButton, stopButton);

  const agentStatus = statusLine("assistant-agent-status");
  const status = statusLine("assistant-status");

  const pendingBox = document.createElement("section");
  pendingBox.id = "assistant-pending";
  pendingBox.className = "assistant-pending";
  pendingBox.setAttribute("role", "region");
  pendingBox.setAttribute("aria-labelledby", "assistant-pending-title");
  pendingBox.hidden = true;
  const pendingTitle = document.createElement("h3");
  pendingTitle.id = "assistant-pending-title";
  const pendingNote = document.createElement("p");
  pendingNote.className = "field-help";

  const itemViews = Object.fromEntries(
    PROPOSAL_ITEMS.map((item) => {
      const block = document.createElement("div");
      block.id = `assistant-pending-${ITEM_ID[item]}`;
      block.className = "assistant-pending-item";
      const label = document.createElement("p");
      label.className = "field-help";
      const diff = document.createElement("pre");
      diff.id = `assistant-diff-${ITEM_ID[item]}`;
      diff.className = "assistant-diff";
      block.append(label, diff);
      const adopt = document.createElement("button");
      adopt.id = `assistant-adopt-${ITEM_ID[item]}`;
      adopt.type = "button";
      return [item, { block, label, diff, adopt }];
    }),
  ) as Record<
    ProposalItem,
    {
      block: HTMLDivElement;
      label: HTMLParagraphElement;
      diff: HTMLPreElement;
      adopt: HTMLButtonElement;
    }
  >;

  const effectiveBlock = document.createElement("div");
  effectiveBlock.className = "assistant-pending-item";
  const effectiveLabel = document.createElement("p");
  effectiveLabel.className = "field-help";
  const effectiveDiff = document.createElement("pre");
  effectiveDiff.id = "assistant-effective";
  effectiveDiff.className = "assistant-diff";
  effectiveBlock.append(effectiveLabel, effectiveDiff);

  const pendingActions = document.createElement("div");
  pendingActions.className = "options-actions";
  const adoptAllButton = document.createElement("button");
  adoptAllButton.id = "assistant-adopt-all";
  adoptAllButton.type = "button";
  const discardButton = document.createElement("button");
  discardButton.id = "assistant-discard";
  discardButton.type = "button";
  pendingActions.append(
    ...PROPOSAL_ITEMS.map((item) => itemViews[item].adopt),
    adoptAllButton,
    discardButton,
  );
  const pendingStatus = statusLine("assistant-adopt-status");
  pendingBox.append(
    pendingTitle,
    pendingNote,
    ...PROPOSAL_ITEMS.map((item) => itemViews[item].block),
    effectiveBlock,
    pendingActions,
    pendingStatus,
  );

  const signInBox = document.createElement("section");
  signInBox.id = "assistant-sign-in";
  signInBox.className = "assistant-pending";
  signInBox.hidden = true;
  const signInRequests = new Map<string, SignInRequestView>();

  element.append(
    title,
    help,
    targetLine,
    valuesLabel,
    valuesNote,
    delegateLabel,
    delegateNote,
    actions,
    agentStatus,
    status,
    signInBox,
    pendingBox,
  );

  const paintSignInRequests = (): void => {
    const copy = text();
    signInBox.hidden = signInRequests.size === 0;
    for (const view of signInRequests.values()) {
      view.label.textContent = copy.aiSignInRequest(view.name);
      view.button.textContent = copy.aiSignInButton;
    }
    signInBox.replaceChildren(
      ...[...signInRequests.values()].map((view) => view.row),
    );
  };

  const clearSignIn = (providerId: string): void => {
    if (!signInRequests.delete(providerId)) return;
    paintSignInRequests();
    options.onRequestChange?.(signInRequests.size > 0);
  };

  const clearAllSignIn = (): void => {
    if (signInRequests.size === 0) return;
    signInRequests.clear();
    paintSignInRequests();
    options.onRequestChange?.(false);
  };

  const requestSignIn = (request: {
    providerId: string;
    name: string;
  }): void => {
    const known = signInRequests.get(request.providerId);
    if (known !== undefined) known.name = request.name;
    else {
      const row = document.createElement("div");
      row.className = "assistant-pending-item";
      const label = document.createElement("p");
      label.className = "field-help";
      const button = document.createElement("button");
      button.type = "button";
      button.addEventListener("click", () => {
        options.onSignIn?.(request.providerId);
      });
      row.append(label, button);
      signInRequests.set(request.providerId, {
        row,
        label,
        button,
        name: request.name,
      });
    }
    paintSignInRequests();
    options.onRequestChange?.(true);
  };

  const renderAgentState = (): void => {
    const copy = text();
    const state = agentState;
    stopButton.disabled = state === null || state.phase === "ended";
    resumeButton.hidden = !(
      state?.phase === "ended" &&
      (state.reason === "expired" ||
        state.reason === "stopped" ||
        state.reason === "reloaded")
    );
    if (state === null) {
      say(agentStatus, "", false);
      return;
    }
    switch (state.phase) {
      case "waiting":
        say(
          agentStatus,
          state.resumed ? copy.aiAgentResumed : copy.aiAgentWaiting,
          false,
        );
        return;
      case "idle":
        say(agentStatus, copy.aiAgentIdle, false);
        return;
      case "refused":
        say(agentStatus, copy.aiAgentRefused, true);
        return;
      case "connected":
        say(
          agentStatus,
          copy.aiAgentConnected(copy.aiAgentKinds[state.lastKind]),
          false,
        );
        return;
      case "ended":
        say(
          agentStatus,
          state.reason === "stopped"
            ? copy.aiAgentStopped
            : state.reason === "expired"
              ? copy.aiAgentExpired(AGENT_SESSION_TTL_MS / 60_000)
              : state.reason === "reloaded"
                ? copy.aiAgentReloaded
                : copy.aiAgentReplaced,
          false,
        );
        return;
    }
  };

  const effectiveLines = (delta: EffectiveDelta | null): string => {
    const copy = text();
    if (delta === null) return copy.aiEffectiveUnavailable;
    const lines = [
      copy.aiEffectiveCounts(delta.before, delta.after),
      ...delta.added.map((name) => `+ ${name}`),
      ...delta.removed.map((name) => `- ${name}`),
      ...delta.changed.map(
        (entry) => `~ ${entry.profileName}: ${entry.keys.join(", ")}`,
      ),
    ];
    if (delta.added.length + delta.removed.length + delta.changed.length === 0)
      lines.push(copy.aiEffectiveNone);
    return lines.join("\n");
  };

  const settingsLines = (plan: SettingsPlan | null | undefined): string => {
    const copy = text();
    if (plan === null || plan === undefined) return copy.aiPlanUnavailable;
    if (!plan.ok) return copy.aiPlanFailed(plan.code);
    if (plan.changed.length === 0) return copy.aiSettingsNone;
    return plan.changed
      .map(
        (change) =>
          `~ ${change.field}: ${showValue(change.before)} → ${showValue(change.after)}`,
      )
      .join("\n");
  };

  const providersLines = (plan: ProvidersPlan | null | undefined): string => {
    const copy = text();
    if (plan === null || plan === undefined) return copy.aiPlanUnavailable;
    if (!plan.ok) return copy.aiPlanFailed(plan.code);
    const addedEntry = (id: string): string[] => {
      const entry = plan.providers.find((candidate) => candidate.id === id);
      if (entry === undefined) return [];
      return Object.entries(entry)
        .filter(([field]) => field !== "id" && field !== "name")
        .map(([field, value]) => `    ${field}: ${showValue(value)}`);
    };
    const lines = [
      ...plan.added.flatMap((entry) => [
        `+ ${entry.name} (${entry.id})`,
        ...addedEntry(entry.id),
      ]),
      ...plan.removed.map((entry) => `- ${entry.name} (${entry.id})`),
      ...plan.changed.flatMap((entry) => [
        `~ ${entry.name} (${entry.id})`,
        ...entry.changes.map(
          (change) =>
            `    ${change.field}: ${showValue(change.before)} → ${showValue(change.after)}`,
        ),
      ]),
    ];
    if (lines.length === 0) lines.push(copy.aiProvidersNone);
    else lines.push(copy.aiProvidersEffect);
    return lines.join("\n");
  };

  const renderProposal = (): void => {
    const copy = text();
    pendingBox.hidden = pending === null;
    if (pending === null) return;
    const proposal = pending.proposal;
    for (const item of PROPOSAL_ITEMS) {
      const view = itemViews[item];
      const proposed = proposal[item];
      view.block.hidden = proposed === undefined;
      view.adopt.hidden = proposed === undefined;
      view.adopt.disabled = adopting;
      if (proposed === undefined) continue;
      if (item === "settings")
        view.diff.textContent = settingsLines(pending.settings);
      else if (item === "providers")
        view.diff.textContent = providersLines(pending.providers);
      else {
        const current = options.current?.[item]?.() ?? "";
        view.diff.textContent =
          proposed === current
            ? copy.aiProposalSame
            : diffLines(current, proposed).join("\n");
      }
    }
    adoptAllButton.hidden =
      PROPOSAL_ITEMS.filter((item) => proposal[item] !== undefined).length < 2;
    adoptAllButton.disabled = adopting;
    discardButton.disabled = adopting;
    effectiveDiff.textContent = effectiveLines(pending.delta);
  };

  const paint = (): void => {
    const copy = text();
    title.textContent = copy.sectionAssistant;
    help.textContent = copy.aiMessageHelp;
    targetLine.hidden = target === null;
    targetLine.textContent =
      target === null
        ? ""
        : copy.assistantTarget({ script: copy.sectionScript }[target]);
    valuesCaption.textContent = copy.aiMessageIncludeValues;
    delegateCaption.textContent = copy.aiDelegateLabel;
    delegateNote.textContent = copy.aiDelegateNote;
    valuesNote.textContent = values.checked
      ? copy.aiMessageValuesOn
      : copy.aiMessageValuesOff;
    agentButton.textContent = copy.aiAgentButton;
    resumeButton.textContent = copy.aiAgentResume;
    copyButton.textContent = copy.aiMessageCopy;
    stopButton.textContent = copy.aiAgentStop;
    pendingTitle.textContent = copy.aiAgentPendingTitle;
    pendingNote.textContent = copy.aiAgentPendingNote;
    for (const item of PROPOSAL_ITEMS) {
      itemViews[item].label.textContent = PLAN_ITEMS.includes(item)
        ? copy.aiPlanDiff(copy.aiProposalItems[item])
        : copy.aiProposalDiff(copy.aiProposalItems[item]);
      itemViews[item].adopt.textContent = copy.aiAdoptItem[item];
    }
    effectiveLabel.textContent = copy.aiEffectiveTitle;
    adoptAllButton.textContent = copy.aiAdoptAll;
    discardButton.textContent = copy.aiAgentDiscard;
    renderAgentState();
    renderProposal();
    paintSignInRequests();
  };

  const copy = async (): Promise<void> => {
    copyButton.disabled = true;
    try {
      await options.writeText(await options.build(values.checked));
      say(status, text().aiMessageCopied, false);
    } catch {
      say(status, text().aiMessageCopyFailed, true);
    } finally {
      copyButton.disabled = false;
    }
  };

  const startAgent = async (): Promise<void> => {
    if (!options.agent) return;
    agentButton.disabled = true;
    const delegated = delegate.checked;
    try {
      await options.agent.start(target);
      delegate.checked = delegated;
    } catch {
      say(agentStatus, text().aiAgentCopyFailed, true);
    } finally {
      agentButton.disabled = false;
    }
  };

  const describeOutcomes = (outcomes: AdoptionOutcomes): string => {
    const copy = text();
    return PROPOSAL_ITEMS.flatMap((item) => {
      const outcome = outcomes[item];
      const name = copy.aiProposalItems[item];
      if (outcome === undefined) return [];
      if (outcome.status === "adopted") return [copy.aiAdopted(name)];
      if (outcome.status === "skipped") return [copy.aiAdoptSkipped(name)];
      return [copy.aiAdoptFailed(name, outcome.reason)];
    }).join(" ");
  };

  const startGates = (items: AgentProposal): ProposalGates => {
    const gates: ProposalGates = {};
    for (const item of PROPOSAL_ITEMS) {
      const value = items[item];
      const gate = options.gates?.[item];
      if (value !== undefined && gate !== undefined) gates[item] = gate(value);
    }
    return gates;
  };

  const announceAdoption = (
    outcomes: AdoptionOutcomes,
    held: readonly ProposalItem[],
    confirm: readonly ProposalItem[],
    source: "user" | "ai",
  ): void => {
    for (const item of PROPOSAL_ITEMS) {
      const outcome = outcomes[item];
      if (outcome === undefined) continue;
      options.onEvent?.(
        outcome.status === "failed"
          ? {
              type: "adoption",
              item,
              status: "failed",
              reason: outcome.reason,
              source,
            }
          : { type: "adoption", item, status: outcome.status, source },
      );
    }
    for (const item of held)
      options.onEvent?.({ type: "permission-needed", item });
    for (const item of confirm)
      options.onEvent?.({ type: "confirmation-needed", item });
  };

  const adopt = async (
    items: AgentProposal,
    source: "user" | "ai" = "user",
  ): Promise<{
    outcomes: AdoptionOutcomes;
    held: ProposalItem[];
    confirm: ProposalItem[];
  } | null> => {
    const adopters = options.adopters;
    const adopted = pending;
    if (adopted === null || adopting || !adopters) return null;
    adopting = true;
    say(pendingStatus, text().aiAdopting, false);
    renderProposal();
    const held: ProposalItem[] = [];
    const confirm: ProposalItem[] = [];
    let outcomes: AdoptionOutcomes;
    try {
      let toAdopt = items;
      let gates: ProposalGates = {};
      if (source === "user") gates = startGates(items);
      else {
        toAdopt = { ...items };
        for (const item of PROPOSAL_ITEMS) {
          const value = toAdopt[item];
          const check = options.agentGates?.[item];
          if (value === undefined || check === undefined) continue;
          const admitted = await check(value).catch(
            (): AdoptResult => ({ ok: false, reason: "PERMISSION_REQUIRED" }),
          );
          if (!admitted.ok && admitted.reason === "PERMISSION_REQUIRED") {
            held.push(item);
            delete toAdopt[item];
          } else if (
            !admitted.ok &&
            admitted.reason === "CONFIRMATION_REQUIRED"
          ) {
            confirm.push(item);
            delete toAdopt[item];
          }
        }
      }
      outcomes = await adoptProposal(
        toAdopt,
        source === "ai" ? { ...adopters, ...options.agentAdopters } : adopters,
        gates,
      );
      if (source === "ai")
        for (const item of PROPOSAL_ITEMS) {
          const outcome = outcomes[item];
          if (
            outcome?.status === "failed" &&
            outcome.reason === "PERMISSION_REQUIRED"
          ) {
            held.push(item);
            delete outcomes[item];
          } else if (
            outcome?.status === "failed" &&
            outcome.reason === "CONFIRMATION_REQUIRED"
          ) {
            confirm.push(item);
            delete outcomes[item];
          }
        }
    } finally {
      adopting = false;
    }
    const failed = PROPOSAL_ITEMS.some(
      (item) =>
        outcomes[item] !== undefined && outcomes[item].status !== "adopted",
    );
    const copy = text();
    const described = [
      describeOutcomes(outcomes),
      ...held.map((item) => copy.aiAdoptHeld(copy.aiProposalItems[item])),
      ...confirm.map((item) =>
        copy.aiAdoptNeedsConfirmation(copy.aiProposalItems[item]),
      ),
    ]
      .filter((line) => line.length > 0)
      .join(" ");
    const message = source === "ai" ? copy.aiAgentActed(described) : described;
    if (pending === adopted) {
      for (const item of PROPOSAL_ITEMS)
        if (outcomes[item]?.status === "adopted") delete adopted.proposal[item];
      if (
        PROPOSAL_ITEMS.every((item) => adopted.proposal[item] === undefined)
      ) {
        pending = null;
        options.onProposalChange?.("cleared");
      }
    }
    if (pending === null) {
      say(pendingStatus, "", false);
      say(status, message, failed);
    } else
      say(
        pendingStatus,
        message,
        failed || held.length > 0 || confirm.length > 0,
      );
    renderProposal();
    announceAdoption(outcomes, held, confirm, source);
    return { outcomes, held, confirm };
  };

  const applyByAgent = async (
    next: AssistantPendingProposal,
  ): Promise<AgentApplyReply> => {
    if (!delegate.checked) {
      showProposal(next);
      const items = PROPOSAL_ITEMS.filter(
        (item) => next.proposal[item] !== undefined,
      );
      return {
        kind: "apply",
        ok: true,
        outcomes: Object.fromEntries(
          items.map((item) => [item, { status: "needs-confirmation" }]),
        ),
        pending: items,
      };
    }
    if (adopting)
      return {
        kind: "apply",
        ok: false,
        code: "BUSY",
        note: "an adoption is already running on the options page; try again",
      };
    showProposal(next);
    const report = await adopt({ ...next.proposal }, "ai");
    if (report === null)
      return {
        kind: "apply",
        ok: false,
        code: "BUSY",
        note: "an adoption is already running on the options page; try again",
      };
    const outcomes: Partial<Record<ProposalItem, AgentApplyOutcome>> = {};
    for (const item of PROPOSAL_ITEMS) {
      const outcome = report.outcomes[item];
      if (outcome === undefined) continue;
      outcomes[item] =
        outcome.status === "failed"
          ? {
              status: "failed",
              reason: redactAdoptionReason(outcome.reason, values.checked),
            }
          : outcome;
    }
    for (const item of report.held)
      outcomes[item] = { status: "needs-permission" };
    for (const item of report.confirm)
      outcomes[item] = { status: "needs-confirmation" };
    return {
      kind: "apply",
      ok: true,
      outcomes,
      pending: PROPOSAL_ITEMS.filter(
        (item) => pending?.proposal[item] !== undefined,
      ),
    };
  };

  const showProposal = (next: AssistantPendingProposal): void => {
    const replaced = PROPOSAL_ITEMS.filter(
      (item) => pending?.proposal[item] !== undefined,
    );
    pending = {
      proposal: { ...next.proposal },
      delta: next.delta,
      settings: next.settings ?? null,
      providers: next.providers ?? null,
    };
    say(pendingStatus, "", false);
    renderProposal();
    options.onProposalChange?.("arrived");
    if (replaced.length > 0)
      options.onEvent?.({ type: "discarded", items: replaced });
  };

  values.addEventListener("change", paint);
  copyButton.addEventListener("click", () => {
    void copy();
  });
  agentButton.addEventListener("click", () => {
    void startAgent();
  });
  resumeButton.addEventListener("click", () => {
    options.agent?.resume();
  });
  stopButton.addEventListener("click", () => {
    options.agent?.stop();
  });
  for (const item of PROPOSAL_ITEMS)
    itemViews[item].adopt.addEventListener("click", () => {
      const proposed = pending?.proposal[item];
      if (proposed !== undefined) void adopt({ [item]: proposed });
    });
  adoptAllButton.addEventListener("click", () => {
    if (pending !== null) void adopt({ ...pending.proposal });
  });
  discardButton.addEventListener("click", () => {
    if (adopting) return;
    const discarded = PROPOSAL_ITEMS.filter(
      (item) => pending?.proposal[item] !== undefined,
    );
    pending = null;
    options.onProposalChange?.("cleared");
    if (discarded.length > 0)
      options.onEvent?.({ type: "discarded", items: discarded });
    say(pendingStatus, "", false);
    renderProposal();
  });
  paint();

  return {
    element,
    setLocale: (next) => {
      locale = next;
      paint();
    },
    setTarget: (next) => {
      target = next;
      paint();
    },
    copy,
    includeValues: () => values.checked,
    setAgentState: (state) => {
      agentState = state;
      if (state.phase === "ended") {
        delegate.checked = false;
        clearAllSignIn();
      }
      agentStatus.setAttribute("role", "status");
      renderAgentState();
    },
    showProposal,
    applyByAgent,
    revokeDelegation: () => {
      delegate.checked = false;
      clearAllSignIn();
    },
    noteAgentActivity: (message) => {
      say(status, text().aiAgentActed(message), false);
    },
    refreshProposal: () => {
      renderProposal();
    },
    requestSignIn,
    clearSignIn,
  };
};
