import { IDENTITY_CENTER_AUTHORIZATION_TTL_MS } from "../domain/identity-center-authorization";
import { diagnosticErrorCategory } from "../domain/diagnostic-error-category";
import type { PressedTarget } from "../domain/approval-notice";
import {
  createProviderDiagnosticEvent,
  type ProviderDiagnosticDetailKey,
  type ProviderDiagnosticLevel,
  type ProviderDiagnosticsSink,
} from "../domain/provider-diagnostics";
import { attemptReport } from "../infrastructure/storage-areas";
import { SWITCH_ROLE_DIAGNOSTIC_PROVIDER_ID } from "./elevation-coordinator";

export type AuthorizationOutcome = { ok: true } | { ok: false; code: string };

export const PRESS_AWAITING_AUTHORIZATION_MAX_AGE_MS =
  IDENTITY_CENTER_AUTHORIZATION_TTL_MS;

export type HeldPressDrop = "replaced" | "authorization-failed" | "too-old";

export interface HeldPress {
  target: PressedTarget;
  resume(): Promise<void>;
  dropped?(reason: HeldPressDrop): void | Promise<void>;
}

export class PressAwaitingAuthorization {
  private held: { press: HeldPress; heldAt: number } | null = null;
  private attempt: Promise<AuthorizationOutcome> | null = null;

  constructor(
    private readonly authorize: (
      target: PressedTarget,
    ) => Promise<AuthorizationOutcome> | null,
    private readonly diagnostics?: ProviderDiagnosticsSink,
    private readonly now: () => number = Date.now,
  ) {}

  hold(press: HeldPress): boolean {
    if (this.attempt === null) {
      const attempt = this.authorize(press.target);
      if (attempt === null) return false;
      this.attempt = attempt;
      void attempt.then(
        (outcome) => this.settle(outcome),
        () => this.settle({ ok: false, code: "AUTHORIZATION_THREW" }),
      );
    }
    const previous = this.held;
    this.held = { press, heldAt: this.now() };
    this.note(
      "SWITCH_ROLE_AUTHORIZATION_HELD",
      {
        profile: press.target.profileName,
        status: previous ? "replaced" : "held",
      },
      "info",
    );
    if (previous !== null) void this.drop(previous.press, "replaced");
    return true;
  }

  private async settle(outcome: AuthorizationOutcome): Promise<void> {
    this.attempt = null;
    const held = this.held;
    this.held = null;
    if (held === null) return;
    const profile = held.press.target.profileName;
    if (!outcome.ok) {
      this.note("SWITCH_ROLE_AUTHORIZATION_DROPPED", {
        profile,
        status: "authorization-failed",
        code: outcome.code,
      });
      await this.drop(held.press, "authorization-failed");
      return;
    }
    if (this.now() - held.heldAt > PRESS_AWAITING_AUTHORIZATION_MAX_AGE_MS) {
      this.note("SWITCH_ROLE_AUTHORIZATION_DROPPED", {
        profile,
        status: "too-old",
      });
      await this.drop(held.press, "too-old");
      return;
    }
    this.note("SWITCH_ROLE_AUTHORIZATION_RESUMED", { profile }, "info");
    try {
      await held.press.resume();
    } catch (error) {
      this.note("SWITCH_ROLE_AUTHORIZATION_RESUME_FAILED", {
        profile,
        status: diagnosticErrorCategory(error),
      });
    }
  }

  private async drop(press: HeldPress, reason: HeldPressDrop): Promise<void> {
    try {
      await press.dropped?.(reason);
    } catch (error) {
      this.note("SWITCH_ROLE_AUTHORIZATION_DROP_FAILED", {
        profile: press.target.profileName,
        status: diagnosticErrorCategory(error),
      });
    }
  }

  private note(
    code: string,
    detail: Partial<Record<ProviderDiagnosticDetailKey, string | number>>,
    level: ProviderDiagnosticLevel = "error",
  ): void {
    const event = createProviderDiagnosticEvent({
      at: this.now(),
      providerId: SWITCH_ROLE_DIAGNOSTIC_PROVIDER_ID,
      area: "switch",
      level,
      code,
      detail,
    });
    attemptReport(() => this.diagnostics?.append(event));
  }
}
