import type { ProposalItem } from "./assistant-proposal";
import type { ProviderAuthSummary } from "../shared/provider-integration-messages";

export type AssistantEventSource = "user" | "ai";

export type AssistantEvent =
  | {
      type: "adoption";
      item: ProposalItem;
      status: "adopted" | "failed" | "skipped";
      reason?: string;
      source: AssistantEventSource;
    }
  | { type: "discarded"; items: ProposalItem[] }
  | {
      type: "provider-fetch";
      providerId: string;
      ok: boolean;
      profileCount?: number;
      code?: string;
      expectations?: { failures: number; reasons?: string[] };
      source: AssistantEventSource;
    }
  | { type: "saved"; item: ProposalItem }
  | { type: "permission-needed"; item: ProposalItem }
  | { type: "confirmation-needed"; item: ProposalItem }
  | {
      type: "sign-in";
      providerId: string;
      ok: boolean;
      code?: string;
      source: AssistantEventSource;
    };

const LEADING_CODE = /^([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+)(?::|$)/;

const codeOf = (reason: string): string =>
  LEADING_CODE.exec(reason)?.[1] ?? "ADOPTION_FAILED";

export const redactAdoptionReason = (
  reason: string,
  includeValues: boolean,
): string => (includeValues ? reason : codeOf(reason));

export const redactAssistantEvent = (
  event: AssistantEvent,
  includeValues: boolean,
): AssistantEvent => {
  if (includeValues) return event;
  if (event.type === "adoption" && event.reason !== undefined)
    return { ...event, reason: redactAdoptionReason(event.reason, false) };
  if (event.type === "provider-fetch" && event.expectations !== undefined)
    return {
      ...event,
      expectations: { failures: event.expectations.failures },
    };
  return event;
};

export const providerFetchEvent = (input: {
  providerId: string;
  ok: boolean;
  code: string | null;
  profileCount: number | undefined;
  expectationFailures?: readonly string[];
  source: AssistantEventSource;
}): AssistantEvent => ({
  type: "provider-fetch",
  providerId: input.providerId,
  ok: input.ok,
  ...(input.profileCount === undefined
    ? {}
    : { profileCount: input.profileCount }),
  ...(input.code === null ? {} : { code: input.code }),
  ...(input.expectationFailures === undefined ||
  input.expectationFailures.length === 0
    ? {}
    : {
        expectations: {
          failures: input.expectationFailures.length,
          reasons: [...input.expectationFailures],
        },
      }),
  source: input.source,
});

const isSignedIn = (auth: ProviderAuthSummary): boolean =>
  auth.authState === "connected";

export const signInEvents = (
  before: readonly ProviderAuthSummary[],
  after: readonly ProviderAuthSummary[],
): AssistantEvent[] =>
  after.flatMap((auth) => {
    if (auth.providerId === null || !isSignedIn(auth)) return [];
    const previous = before.find(
      (candidate) => candidate.providerId === auth.providerId,
    );
    if (previous === undefined || isSignedIn(previous)) return [];
    return [
      {
        type: "sign-in",
        providerId: auth.providerId,
        ok: true,
        source: "user",
      },
    ];
  });

export const signInFailedEvent = (input: {
  providerId: string;
  code: string;
}): AssistantEvent => ({
  type: "sign-in",
  providerId: input.providerId,
  ok: false,
  code: input.code,
  source: "user",
});
