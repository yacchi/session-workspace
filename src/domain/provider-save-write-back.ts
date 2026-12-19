import { applySessionDeclarations } from "./derived-identity-center-providers";
import { identityCenterConnectionsOfIni } from "./identity-center-from-config";
import { parseIni, type ParsedIni } from "./ini";
import { type ProviderEntry, withSessionTags } from "./provider-integration";
import {
  planProviderSessionAppend,
  writeProviderEditBack,
  type ProviderWriteBackFailure,
} from "./provider-session-write-back";

type S3ProviderEntry = Extract<ProviderEntry, { kind: "s3" }>;

export type ProviderSave =
  | { kind: "keep"; entry: ProviderEntry }
  | {
      kind: "write";
      text: string;
      entry: S3ProviderEntry;
      sessionName: string;
    }
  | { kind: "refuse"; reason: ProviderWriteBackFailure; sessionName: string };

const readIni = (raw: string): ParsedIni | null => {
  if (raw.trim() === "") return null;
  try {
    return parseIni(raw, "tolerant", { allowNoProfiles: true });
  } catch {
    return null;
  }
};

const sessionExists = (parsed: ParsedIni, name: string): boolean =>
  parsed.sections.some(
    (section) => section.type === "sso-session" && section.name === name,
  );

const appendOrKeep = (
  raw: string,
  providers: readonly ProviderEntry[],
  entry: ProviderEntry,
): ProviderSave => {
  const list = providers.some((provider) => provider.id === entry.id)
    ? providers.map((provider) => (provider.id === entry.id ? entry : provider))
    : [...providers, entry];
  const plan = planProviderSessionAppend(raw, list, entry);
  if (plan.kind === "append") {
    return {
      kind: "write",
      text: plan.text,
      entry: plan.entry,
      sessionName: plan.sessionName,
    };
  }
  if (plan.kind === "refuse") {
    return {
      kind: "refuse",
      reason: plan.reason,
      sessionName: plan.sessionName,
    };
  }
  return { kind: "keep", entry };
};

export const planProviderSave = (
  raw: string,
  providers: readonly ProviderEntry[],
  current: ProviderEntry | null,
  next: ProviderEntry,
): ProviderSave => {
  if (next.kind !== "s3") return { kind: "keep", entry: next };
  const parsed = readIni(raw);
  if (parsed === null) return { kind: "keep", entry: next };

  let entry: ProviderEntry = next;
  if (
    current !== null &&
    current.kind === "s3" &&
    current.derivedFrom !== null
  ) {
    if (sessionExists(parsed, current.derivedFrom)) {
      if (
        next.name !== current.name &&
        providers.some(
          (other) =>
            other.id !== next.id &&
            other.kind === "s3" &&
            other.derivedFrom === next.name,
        )
      ) {
        return { kind: "refuse", reason: "name-taken", sessionName: next.name };
      }
      const written = writeProviderEditBack(raw, current, next);
      if (written.ok) {
        return {
          kind: "write",
          text: written.text,
          entry: written.entry,
          sessionName: written.entry.derivedFrom ?? next.name,
        };
      }
      return {
        kind: "refuse",
        reason: written.reason,
        sessionName: written.sessionName,
      };
    }
    entry = withSessionTags({ ...next, derivedFrom: null }, null);
  } else if (next.derivedFrom !== null) {
    if (current !== null) return { kind: "keep", entry: next };
    const sessionName = next.derivedFrom;
    const connection = identityCenterConnectionsOfIni(parsed).find(
      (candidate) => candidate.sessionName === sessionName,
    );
    if (connection === undefined) return { kind: "keep", entry: next };
    const declared = applySessionDeclarations(next, connection);
    const written = writeProviderEditBack(raw, declared, declared);
    if (!written.ok) {
      return {
        kind: "refuse",
        reason: written.reason,
        sessionName: written.sessionName,
      };
    }
    if (written.text === raw) return { kind: "keep", entry: declared };
    return {
      kind: "write",
      text: written.text,
      entry: written.entry,
      sessionName,
    };
  }

  return appendOrKeep(raw, providers, entry);
};
