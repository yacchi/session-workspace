import { afterEach, expect, it, vi } from "vitest";

import type { ProviderDiagnosticsSink } from "../src/domain/provider-diagnostics";
import { SandboxScriptAdapter } from "../src/infrastructure/sandbox-script-adapter";
import type {
  SandboxFramePort,
  SandboxWindowPort,
} from "../src/infrastructure/sandbox-frame";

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
  "[sample]\naws_account_id=210987654321\nrole_name=example-admin\nregion=us-east-1\n",
)}`;

afterEach(() => vi.useRealTimers());

it("a diagnostics sink that throws synchronously does not stop a timed-out validation from resolving", async () => {
  vi.useFakeTimers();
  const parent = parentWindowFake();
  const frame = new FakeSandboxFrame();
  const sink = {
    append: () => {
      throw new Error("sink refused");
    },
  } as unknown as ProviderDiagnosticsSink;
  const adapter = new SandboxScriptAdapter(
    parent.port,
    frame,
    () => "aaaaaaaaaaaaaaaa",
    50,
    sink,
    () => 1_753_578_123_000,
  );

  const pending = adapter.validateSyntax(validSource);
  await vi.advanceTimersByTimeAsync(51);

  await expect(pending).resolves.toEqual({
    ok: false,
    code: "SCRIPT_TIMEOUT",
    detail: null,
  });
  expect(frame.recreated).toBe(1);
});
