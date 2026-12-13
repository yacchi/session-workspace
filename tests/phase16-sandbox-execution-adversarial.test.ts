import { afterEach, describe, expect, it, vi } from "vitest";

import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import { SandboxScriptAdapter } from "../src/infrastructure/sandbox-script-adapter";
import type {
  SandboxFramePort,
  SandboxWindowPort,
} from "../src/infrastructure/sandbox-frame";
import type { ScriptResponse } from "../src/shared/script-messages";

// The parent adapter is the only side that can stop a run executing directly
// in the sandbox frame (there is no Worker to terminate anymore), so these
// tests attack the timer/frame-recreation machinery itself: a frame that
// answers only after its own timeout has already fired, two runs racing on
// the same frame, and the recreate() call count that lets the feature
// survive a single bad script instead of being wedged by it.
class FakeSandboxFrame implements SandboxFramePort {
  created = 0;
  recreated = 0;
  unavailable = false;
  current: { postMessage: (message: unknown) => void } | null = null;
  readonly posted: unknown[] = [];

  ready(): Promise<SandboxWindowPort | null> {
    if (this.unavailable) return Promise.resolve(null);
    if (!this.current) {
      this.created += 1;
      this.current = { postMessage: (message) => this.posted.push(message) };
    }
    return Promise.resolve(this.current);
  }

  recreate(): void {
    this.recreated += 1;
    this.current = null;
  }
}

const parentWindowFake = () => {
  const listeners = new Set<(event: MessageEvent<unknown>) => void>();
  return {
    listeners,
    port: {
      addEventListener: (
        _type: "message",
        listener: (event: MessageEvent<unknown>) => void,
      ) => listeners.add(listener),
      removeEventListener: (
        _type: "message",
        listener: (event: MessageEvent<unknown>) => void,
      ) => listeners.delete(listener),
    },
    deliver: (source: unknown, origin: string, data: unknown) => {
      for (const listener of [...listeners])
        listener({ source, origin, data } as unknown as MessageEvent<unknown>);
    },
  };
};

const validSource = `() => ${JSON.stringify(
  "[sample]\naws_account_id=123456789012\nrole_name=ReadOnly\nregion=us-east-1\n",
)}`;

const syntaxValid = (nonceValue: string): ScriptResponse => ({
  protocolVersion: 1,
  nonce: nonceValue,
  type: "SCRIPT_RESULT",
  payload: { kind: "syntax-valid" },
});

describe("sandbox execution adversarial: timeout/recreate races", () => {
  afterEach(() => vi.useRealTimers());

  it("ignores a response that arrives after its own timeout instead of double-reporting", async () => {
    vi.useFakeTimers();
    const parent = parentWindowFake();
    const frame = new FakeSandboxFrame();
    const events: ProviderDiagnosticEvent[] = [];
    const adapter = new SandboxScriptAdapter(
      parent.port,
      frame,
      () => "aaaaaaaaaaaaaaaa",
      50,
      {
        append: async (event) => {
          events.push(event);
        },
      },
      () => 1_753_578_123_000,
    );

    const pending = adapter.validateSyntax(validSource);
    await vi.advanceTimersByTimeAsync(51);
    const result = await pending;
    expect(result).toEqual({
      ok: false,
      code: "SCRIPT_TIMEOUT",
      detail: null,
    });
    expect(frame.recreated).toBe(1);
    expect(events).toHaveLength(1);

    // The stuck script now "finishes" and posts back, after the timeout has
    // already resolved the caller's promise and torn the listener down.
    parent.deliver({}, "null", syntaxValid("aaaaaaaaaaaaaaaa"));
    await Promise.resolve();

    // The already-settled promise must not change, and no extra diagnostic
    // or recreate() call should have been produced by the late arrival.
    expect(result).toEqual({
      ok: false,
      code: "SCRIPT_TIMEOUT",
      detail: null,
    });
    expect(events).toHaveLength(1);
    expect(frame.recreated).toBe(1);
    expect(parent.listeners.size).toBe(0);
  });

  it("keeps a still-pending request alive when an earlier one times out and recreates the frame", async () => {
    vi.useFakeTimers();
    const parent = parentWindowFake();
    const frame = new FakeSandboxFrame();
    let call = 0;
    const nonces = ["1111111111111111", "2222222222222222"];
    const adapter = new SandboxScriptAdapter(
      parent.port,
      frame,
      () => {
        const value = nonces[call] ?? "ffffffffffffffff";
        call += 1;
        return value;
      },
      50,
    );

    // Call 1 starts at t=0 and is left to hang (its timer fires at t=50).
    const first = adapter.validateSyntax(validSource);
    await Promise.resolve();
    expect(frame.created).toBe(1);
    const boundWindowForSecond = frame.current;

    // Call 2 starts at t=30, on the SAME frame instance (not yet recreated),
    // so its own timer fires later, at t=80.
    await vi.advanceTimersByTimeAsync(30);
    const second = adapter.validateSyntax(validSource);
    await Promise.resolve();
    expect(frame.posted).toHaveLength(2);
    expect(frame.created).toBe(1); // still the same, not-yet-recreated frame

    // t=50: call 1's timer fires. It must resolve as a timeout AND recreate
    // the frame, without touching call 2, which is still legitimately in
    // flight on the (now logically stale, but still bound) window reference.
    await vi.advanceTimersByTimeAsync(20);
    expect(await first).toEqual({
      ok: false,
      code: "SCRIPT_TIMEOUT",
      detail: null,
    });
    expect(frame.recreated).toBe(1);

    // Before call 2's own timeout (t=80) fires, its response arrives. It must
    // still be honoured — the first request's timeout/recreate must not have
    // cancelled, pre-empted, or corrupted the second, independent request.
    parent.deliver(
      boundWindowForSecond,
      "null",
      syntaxValid("2222222222222222"),
    );
    await Promise.resolve();
    expect(await second).toEqual({ ok: true, kind: "syntax-valid" });

    // And the second call resolving via its real response — not via a
    // timeout — must not have caused any further, spurious recreate() call.
    expect(frame.recreated).toBe(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(frame.recreated).toBe(1);
  });

  it("recreates the frame exactly once per timeout, never zero and never more than once", async () => {
    vi.useFakeTimers();
    const parent = parentWindowFake();
    const frame = new FakeSandboxFrame();
    const adapter = new SandboxScriptAdapter(
      parent.port,
      frame,
      () => "3333333333333333",
      50,
    );

    const run1 = adapter.validateSyntax(validSource);
    await vi.advanceTimersByTimeAsync(51);
    await run1;
    expect(frame.recreated).toBe(1);

    // Advancing further, with no new request pending, must not trigger any
    // further recreate() calls: the timer that fired is gone with its run.
    await vi.advanceTimersByTimeAsync(500);
    expect(frame.recreated).toBe(1);

    const run2 = adapter.validateSyntax(validSource);
    await vi.advanceTimersByTimeAsync(51);
    await run2;
    expect(frame.recreated).toBe(2);
  });

  it("reports a start-up failure (frame never becomes usable) as SCRIPT_SANDBOX_UNAVAILABLE, never SCRIPT_TIMEOUT", async () => {
    vi.useFakeTimers();
    const parent = parentWindowFake();
    const frame = new FakeSandboxFrame();
    frame.unavailable = true;
    const adapter = new SandboxScriptAdapter(
      parent.port,
      frame,
      () => "4444444444444444",
      50,
    );

    const pending = adapter.validateSyntax(validSource);
    // Advance well past the timeout window: a start-up failure must resolve
    // immediately through its own path and must never be left for the timer.
    await vi.advanceTimersByTimeAsync(200);
    expect(await pending).toEqual({
      ok: false,
      code: "SCRIPT_SANDBOX_UNAVAILABLE",
      detail: null,
    });
    expect(frame.posted).toHaveLength(0);
  });
});
