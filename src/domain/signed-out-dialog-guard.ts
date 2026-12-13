export type SignedOutGuardEvent =
  | "pointerdown"
  | "mousedown"
  | "mouseup"
  | "click"
  | "keydown";

export type SignedOutGuardDecision = "pass" | "swallow" | "swallow-and-reload";

export interface SignedOutGuardInput {
  readonly enabled: boolean;
  readonly modalPresent: boolean;
  readonly targetInsideModal: boolean;
  readonly targetIsSignInAgainButton: boolean;
  readonly kind: SignedOutGuardEvent;
  readonly key?: string;
}

export const SIGN_IN_AGAIN_MODAL_SELECTOR =
  '[data-testid="awsc-sign-in-again-modal"]';

export const isSignInAgainLabel = (text: string): boolean =>
  /もう一度サインイン|Sign in again/i.test(text);

export const decideSignedOutDialogGuard = (
  input: SignedOutGuardInput,
): SignedOutGuardDecision => {
  if (!input.enabled || !input.modalPresent) return "pass";
  if (input.kind === "keydown")
    return input.key === "Escape" ? "swallow" : "pass";
  if (!input.targetInsideModal) return "pass";
  if (input.kind === "click" && input.targetIsSignInAgainButton)
    return "swallow-and-reload";
  return "swallow";
};
