import type { SameAccountEntry } from "./ui-settings";
import { differentiatorOf } from "./session";
import type { IdentitySlotKey } from "./session";

export type SameAccountDecision =
  | { kind: "add" }
  | { kind: "replace"; slotKey: IdentitySlotKey }
  | { kind: "blocked"; reason: "posting-session-gone" };

export const sameAccountDecisionFor = (input: {
  entry: SameAccountEntry;
  currentSlotKey: IdentitySlotKey | null;
  currentAccountRef: string | null;
  targetAccountRef: string | null;
  postingSessionHeld?: boolean | null;
}): SameAccountDecision => {
  if (input.entry === "add") return { kind: "add" };
  if (!input.currentSlotKey || !input.currentAccountRef) return { kind: "add" };
  if (input.currentAccountRef !== input.targetAccountRef)
    return { kind: "add" };
  if (input.postingSessionHeld === false)
    return { kind: "blocked", reason: "posting-session-gone" };
  return { kind: "replace", slotKey: input.currentSlotKey };
};

export const slotMoves = (
  tabs: readonly { id: number; url: string }[],
  toDifferentiator: string,
  rewrite: (url: string, differentiator: string) => string | null,
): { id: number; url: string }[] =>
  tabs.flatMap((tab) => {
    const url = rewrite(tab.url, toDifferentiator);
    return url === null || url === tab.url ? [] : [{ id: tab.id, url }];
  });

export const accountOfSlotHost = (url: string): string | null => {
  const differentiator = differentiatorOf(url);
  if (differentiator === null) return null;
  const account = differentiator.slice(0, differentiator.indexOf("-"));
  return /^\d{12}$/.test(account) ? account : null;
};
