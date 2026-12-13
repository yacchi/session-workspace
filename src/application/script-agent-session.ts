import {
  AGENT_AI_WAITING_HEADER,
  AGENT_CHALLENGE_HEADER,
  AGENT_JOB_HEADER,
  AGENT_POLL_INTERVAL_MS,
  AGENT_NEXT_TIMEOUT_MS,
  AGENT_POLL_MAX_INTERVAL_MS,
  AGENT_PROOF_HEADER,
  AGENT_SECRET_HEADER,
  AGENT_SESSION_TTL_MS,
  toBase64Url,
  type AgentCredentials,
  type AgentJob,
  type AgentJobKind,
} from "./script-agent-bridge";
import type { AssistantEvent } from "./assistant-event";
import {
  parseAgentProposal,
  proposalItemFailures,
  type AgentProposal,
} from "./assistant-proposal";

export interface AgentHandlers {
  context(): Promise<unknown>;
  inspect(script: string): Promise<unknown>;
  preview(proposal: AgentProposal): Promise<unknown>;
  apply(proposal: AgentProposal): Promise<unknown>;
  refresh(providerId: string | null): Promise<unknown>;
}

export type AgentSessionState =
  | { phase: "waiting"; resumed?: true }
  | { phase: "connected"; lastKind: AgentJobKind }
  | { phase: "idle"; lastKind: AgentJobKind }
  | { phase: "refused" }
  | {
      phase: "ended";
      reason: "stopped" | "expired" | "replaced" | "reloaded";
      lastKind: AgentJobKind | null;
    };

export interface AgentSession {
  stop(): void;
  notify(event: AssistantEvent): Promise<void>;
}

export interface AgentSessionOptions {
  port: number;
  secret: string;
  proof: string;
  handlers: AgentHandlers;
  onState(state: AgentSessionState): void;
  onConnectionLost?(): void;
  onDeadline?(deadline: number): void;
  sign?: (key: string, message: string) => Promise<string>;
  fetch?: typeof fetch;
  setTimeout?: typeof setTimeout;
  clearTimeout?: typeof clearTimeout;
  now?: () => number;
  intervalMs?: number;
  maxIntervalMs?: number;
  ttlMs?: number;
  nextTimeoutMs?: number;
}

const RESULT_TIMEOUT_MS = 5_000;

type EndReason = "stopped" | "expired" | "replaced";

interface RunningSession {
  end(reason: EndReason): void;
  done(): boolean;
  notify(event: AssistantEvent): Promise<void>;
}

const isAgentJobKind = (value: unknown): value is AgentJobKind =>
  value === "context" ||
  value === "inspect" ||
  value === "preview" ||
  value === "refresh" ||
  value === "apply";

const scriptOf = (payload: string): string | null => {
  const parsed = parseJson(payload);
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    Object.keys(parsed).length !== 1 ||
    typeof (parsed as { script?: unknown }).script !== "string"
  )
    return null;
  return (parsed as { script: string }).script;
};

const jobOf = (value: unknown): (AgentJob & { id: string }) | null => {
  if (typeof value !== "object" || value === null) return null;
  const { id, kind, payload } = value as Record<string, unknown>;
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{16,64}$/.test(id)) return null;
  if (!isAgentJobKind(kind) || typeof payload !== "string") return null;
  return { id, kind, payload };
};

const hmacSha256 = async (key: string, message: string): Promise<string> => {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    cryptoKey,
    encoder.encode(message),
  );
  return toBase64Url(new Uint8Array(signature));
};

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const runSession = (
  options: AgentSessionOptions,
  resumed: boolean,
): RunningSession => {
  const send: typeof fetch =
    options.fetch ?? ((input, init) => fetch(input, init));
  const later: typeof setTimeout = options.setTimeout ?? setTimeout;
  const cancel: typeof clearTimeout = options.clearTimeout ?? clearTimeout;
  const clock = options.now ?? Date.now;
  const sign = options.sign ?? hmacSha256;
  const intervalMs = options.intervalMs ?? AGENT_POLL_INTERVAL_MS;
  const maxIntervalMs = options.maxIntervalMs ?? AGENT_POLL_MAX_INTERVAL_MS;
  const ttlMs = options.ttlMs ?? AGENT_SESSION_TTL_MS;
  const nextTimeoutMs = options.nextTimeoutMs ?? AGENT_NEXT_TIMEOUT_MS;
  const base = `http://127.0.0.1:${options.port}`;
  const headers = { [AGENT_SECRET_HEADER]: options.secret };

  let ended = false;
  let lastKind: AgentJobKind | null = null;
  let shown: AgentSessionState["phase"] | null = null;
  let deadline = 0;
  let ttlTimer: ReturnType<typeof setTimeout> | null = null;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;
  let inFlight: AbortController | null = null;
  let failedGap = intervalMs;
  let connected = false;
  let verified = false;

  const emit = (state: AgentSessionState): void => {
    if (ended) return;
    shown = state.phase;
    options.onState(state);
  };

  const end = (reason: EndReason): void => {
    if (ended) return;
    ended = true;
    if (pollTimer !== null) cancel(pollTimer);
    if (ttlTimer !== null) cancel(ttlTimer);
    inFlight?.abort();
    options.onState({ phase: "ended", reason, lastKind });
  };

  const armTtl = (): void => {
    if (ttlTimer !== null) cancel(ttlTimer);
    deadline = clock() + ttlMs;
    options.onDeadline?.(deadline);
    ttlTimer = later(() => end("expired"), ttlMs);
  };

  const request = async (
    path: string,
    init: RequestInit,
    timeoutMs: number,
  ): Promise<{
    status: number;
    text: string;
    aiWaiting: boolean;
    proof: string | null;
  } | null> => {
    const controller = new AbortController();
    inFlight = controller;
    const timeout = later(() => controller.abort(), timeoutMs);
    try {
      const response = await send(`${base}${path}`, {
        ...init,
        cache: "no-store",
        signal: controller.signal,
      });
      return {
        status: response.status,
        text: await response.text(),
        aiWaiting: response.headers?.get(AGENT_AI_WAITING_HEADER) === "1",
        proof: response.headers?.get(AGENT_PROOF_HEADER) ?? null,
      };
    } catch {
      verified = false;
      return null;
    } finally {
      cancel(timeout);
      inFlight = null;
    }
  };

  const pollJob = async (): Promise<{
    reachable: boolean;
    held: boolean;
    gone: boolean;
    job: (AgentJob & { id: string }) | null;
  }> => {
    const response = await request("/next", { headers }, nextTimeoutMs);
    if (response === null)
      return { reachable: false, held: false, gone: false, job: null };
    if (response.aiWaiting && !ended) armTtl();
    if (response.status === 403) emit({ phase: "refused" });
    const settled = { reachable: true, held: response.status === 204 };
    if (response.status === 410) return { ...settled, gone: true, job: null };
    if (response.status !== 200) return { ...settled, gone: false, job: null };
    return {
      ...settled,
      gone: false,
      job: jobOf(parseJson(response.text)),
    };
  };

  const runJob = async (job: AgentJob): Promise<unknown> => {
    try {
      if (job.kind === "context") return await options.handlers.context();
      if (job.kind === "inspect") {
        const script = scriptOf(job.payload);
        if (script === null)
          return { kind: job.kind, ok: false, code: "PROPOSAL_INVALID" };
        return await options.handlers.inspect(script);
      }
      if (job.kind === "refresh")
        return await options.handlers.refresh(
          job.payload.length > 0 ? job.payload : null,
        );
      const proposal = parseAgentProposal(job.payload);
      if (proposal === null)
        return { kind: job.kind, ok: false, code: "PROPOSAL_INVALID" };
      const failures = proposalItemFailures(proposal);
      if (failures !== null) return { kind: job.kind, ok: false, ...failures };
      if (job.kind === "preview")
        return await options.handlers.preview(proposal);
      if (job.kind === "apply") return await options.handlers.apply(proposal);
    } catch {
      return { kind: job.kind, ok: false, error: "handler-failed" };
    }
  };

  const handshake = async (): Promise<
    "verified" | "refused" | "unreachable"
  > => {
    const challenge = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
    const response = await request(
      "/hello",
      { headers: { [AGENT_CHALLENGE_HEADER]: challenge } },
      RESULT_TIMEOUT_MS,
    );
    if (response === null) return "unreachable";
    const expected = await sign(options.proof, challenge).catch(() => null);
    if (expected !== null && response.proof === expected) {
      verified = true;
      return "verified";
    }
    return "refused";
  };

  const post = async (jobId: string, reply: unknown): Promise<void> => {
    await request(
      "/result",
      {
        method: "POST",
        headers: {
          ...headers,
          [AGENT_JOB_HEADER]: jobId,
          "content-type": "application/json",
        },
        body: JSON.stringify(reply),
      },
      RESULT_TIMEOUT_MS,
    );
  };

  const notify = async (event: AssistantEvent): Promise<void> => {
    if (ended || !connected || !verified) return;
    armTtl();
    const controller = new AbortController();
    const timeout = later(() => controller.abort(), RESULT_TIMEOUT_MS);
    try {
      await send(`${base}/event`, {
        method: "POST",
        cache: "no-store",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify(event),
        signal: controller.signal,
      });
    } catch {
      verified = false;
      return;
    } finally {
      cancel(timeout);
    }
  };

  const schedule = (wait: number): void => {
    pollTimer = later(() => {
      pollTimer = null;
      void cycle();
    }, wait);
  };

  const nextWait = (reachable: boolean): number => {
    if (reachable) {
      failedGap = intervalMs;
      return intervalMs;
    }
    const wait = failedGap;
    failedGap = Math.min(failedGap * 2, maxIntervalMs);
    return wait;
  };

  const cycle = async (): Promise<void> => {
    if (ended) return;
    if (clock() >= deadline) {
      end("expired");
      return;
    }
    if (!verified) {
      const hello = await handshake();
      if (ended) return;
      if (hello !== "verified") {
        const wasConnected = connected;
        connected = false;
        if (wasConnected) options.onConnectionLost?.();
        if (hello === "refused") emit({ phase: "refused" });
        else if (lastKind !== null && shown === "connected")
          emit({ phase: "idle", lastKind });
        schedule(nextWait(hello === "refused"));
        return;
      }
    }
    const { reachable, held, gone, job } = await pollJob();
    const wasConnected = connected;
    connected = verified && reachable;
    if (wasConnected && !connected) options.onConnectionLost?.();
    if (gone) {
      end("stopped");
      return;
    }
    if (!reachable && lastKind !== null && shown === "connected")
      emit({ phase: "idle", lastKind });
    if (job !== null && !ended) {
      armTtl();
      lastKind = job.kind;
      emit({ phase: "connected", lastKind: job.kind });
      const reply = await runJob(job);
      if (!ended) await post(job.id, reply);
      if (!ended) armTtl();
    }
    if (!ended) {
      const wait = nextWait(reachable);
      schedule(held || job !== null ? 0 : wait);
    }
  };

  armTtl();
  emit(resumed ? { phase: "waiting", resumed: true } : { phase: "waiting" });
  void cycle();

  return { end, done: () => ended, notify };
};

export const startAgentSession = (
  options: AgentSessionOptions,
): AgentSession => {
  const running = runSession(options, false);
  return { stop: () => running.end("stopped"), notify: running.notify };
};

export const createAgentSessionController = (
  base: Omit<
    AgentSessionOptions,
    "port" | "secret" | "proof" | "onState" | "onDeadline"
  > & {
    onState(state: AgentSessionState): void;
    onAttachment?(attachment: AgentCredentials & { expiresAt: number }): void;
  },
) => {
  const { onAttachment, ...rest } = base;
  let current: RunningSession | null = null;
  let kept: AgentCredentials | null = null;
  const run = (
    credentials: AgentCredentials,
    resumed: boolean,
  ): RunningSession => {
    const own = {
      port: credentials.port,
      secret: credentials.secret,
      proof: credentials.proof,
    };
    return runSession(
      {
        ...rest,
        ...own,
        onDeadline: (deadline) =>
          onAttachment?.({ ...own, expiresAt: deadline }),
      },
      resumed,
    );
  };
  return {
    start(credentials: AgentCredentials): void {
      current?.end("replaced");
      kept = credentials;
      current = run(credentials, false);
    },
    stop(): void {
      current?.end("stopped");
    },
    notify(event: AssistantEvent): Promise<void> {
      return current?.notify(event) ?? Promise.resolve();
    },
    resume(): void {
      if (kept === null || (current !== null && !current.done())) return;
      current = run(kept, true);
    },
    restore(credentials: AgentCredentials): void {
      if (kept !== null) return;
      kept = credentials;
      base.onState({ phase: "ended", reason: "reloaded", lastKind: null });
    },
  };
};
