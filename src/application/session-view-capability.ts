import type { BrowsingRealm, RequestOrigin } from "../domain/browsing-realm";
import type { RecoveryState } from "../domain/lifecycle";
import {
  sameSessionInstance,
  type SessionInstanceRef,
} from "../domain/session";
import type { EntryRouteKind } from "../domain/session-projection";
import {
  sameSessionResolution,
  type SessionResolution,
} from "../domain/session-resolution";
import type { SessionViewCommandKind } from "../shared/session-view-messages";

export interface RecoveryBinding {
  operationId: string;
  state: RecoveryState;
}

export interface SessionViewCapabilityBinding {
  senderContext: string;
  realm: BrowsingRealm;
  windowId: number;
  kind: SessionViewCommandKind;
  target: SessionInstanceRef;
  source: SessionInstanceRef | null;
  configurationRevision: number;
  route: EntryRouteKind;
  entry: Pick<SessionResolution, "basis" | "entryProfileName"> | null;
  status: "active" | "expired" | "inactive";
  generation: number;
  recovery: RecoveryBinding | null;
  expiresAt: number;
}

export type SessionViewCapabilityClaim = Pick<
  SessionViewCapabilityBinding,
  "senderContext" | "kind" | "target" | "source"
>;

export type SessionViewCapabilitySession =
  | { held: false }
  | {
      held: true;
      instance: SessionInstanceRef;
      generation: number;
      status: "active" | "expired" | "inactive";
      route: EntryRouteKind;
      entry: Pick<SessionResolution, "basis" | "entryProfileName"> | null;
      configurationRevision: number;
    };

export interface SessionViewCapabilityWorld {
  origin: RequestOrigin;
  automationEnabled: boolean;
  session: SessionViewCapabilitySession;
  recovery: RecoveryBinding | null;
}

export type SessionViewCapabilityRefusal =
  | "unknown-token"
  | "token-expired"
  | "sender"
  | "kind"
  | "target"
  | "source"
  | "origin-unverified"
  | "realm"
  | "window"
  | "automation-disabled"
  | "session-gone"
  | "activation"
  | "generation"
  | "status"
  | "route"
  | "entry-profile"
  | "configuration"
  | "recovery-gone"
  | "recovery-moved";

const sameSource = (
  left: SessionInstanceRef | null,
  right: SessionInstanceRef | null,
): boolean =>
  left === null || right === null
    ? left === right
    : sameSessionInstance(left, right);

export const capabilityRefusal = (
  binding: SessionViewCapabilityBinding,
  claim: SessionViewCapabilityClaim,
  world: SessionViewCapabilityWorld,
  now: number,
): SessionViewCapabilityRefusal | null => {
  if (binding.expiresAt <= now) return "token-expired";
  if (binding.senderContext !== claim.senderContext) return "sender";
  if (binding.kind !== claim.kind) return "kind";
  if (!sameSessionInstance(binding.target, claim.target)) return "target";
  if (!sameSource(binding.source, claim.source)) return "source";
  if (!world.origin.verified) return "origin-unverified";
  if (binding.realm !== world.origin.realm) return "realm";
  if (binding.windowId !== world.origin.windowId) return "window";
  if (!world.automationEnabled) return "automation-disabled";
  if (!world.session.held) return "session-gone";
  if (!sameSessionInstance(binding.target, world.session.instance))
    return "activation";
  if (binding.generation !== world.session.generation) return "generation";
  if (binding.status !== world.session.status) return "status";
  if (binding.route !== world.session.route) return "route";
  if (!sameSessionResolution(binding.entry, world.session.entry))
    return "entry-profile";
  if (binding.configurationRevision !== world.session.configurationRevision)
    return "configuration";
  if (binding.recovery !== null) {
    if (world.recovery === null) return "recovery-gone";
    if (
      binding.recovery.operationId !== world.recovery.operationId ||
      binding.recovery.state !== world.recovery.state
    )
      return "recovery-moved";
  }
  return null;
};

type SessionViewCapabilityOffer = Omit<
  SessionViewCapabilityBinding,
  "expiresAt"
>;

const sameOffer = (
  left: SessionViewCapabilityBinding,
  right: SessionViewCapabilityOffer,
): boolean =>
  JSON.stringify({ ...left, expiresAt: null }) ===
  JSON.stringify({ ...right, expiresAt: null });

export class SessionViewCapabilityBroker {
  private readonly tokens = new Map<string, SessionViewCapabilityBinding>();
  private readonly held = new Set<string>();
  constructor(
    private readonly now: () => number,
    private readonly id: () => string,
    private readonly ttlMs: number,
    private readonly limit: number,
  ) {}
  issue(
    binding: SessionViewCapabilityOffer,
    actionId: string = this.id(),
  ): string {
    this.tokens.set(actionId, {
      ...binding,
      expiresAt: this.now() + this.ttlMs,
    });
    while (this.tokens.size > this.limit) {
      const oldest = this.tokens.keys().next().value;
      if (typeof oldest !== "string") break;
      this.drop(oldest);
    }
    return actionId;
  }
  issueHeld(binding: SessionViewCapabilityOffer): string {
    for (const [actionId, live] of this.tokens)
      if (live.expiresAt > this.now() && sameOffer(live, binding))
        return actionId;
    const actionId = this.issue(binding);
    this.held.add(actionId);
    return actionId;
  }
  replaceFor(
    senderContext: string,
  ): (binding: SessionViewCapabilityOffer) => string {
    const carried = [...this.tokens].filter(([actionId]) =>
      this.held.has(actionId),
    );
    this.revokeFor(senderContext);
    return (binding) =>
      this.issue(
        binding,
        carried.find(([, prior]) => sameOffer(prior, binding))?.[0],
      );
  }
  private drop(actionId: string): void {
    this.tokens.delete(actionId);
    this.held.delete(actionId);
  }
  revokeFor(senderContext: string): void {
    for (const [actionId, binding] of this.tokens)
      if (binding.senderContext === senderContext) this.drop(actionId);
  }
  claim(actionId: string): SessionViewCapabilityBinding | null {
    const binding = this.tokens.get(actionId) ?? null;
    this.drop(actionId);
    for (const [key, other] of this.tokens)
      if (other.expiresAt <= this.now()) this.drop(key);
    return binding;
  }
}
