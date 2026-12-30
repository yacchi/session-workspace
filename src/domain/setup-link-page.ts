import { parseSetupPayload } from "./organization-location";
import type { OptionsSectionId } from "./options-section";

export interface SetupLink {
  kind: "setup" | "check";
  payload: string;
}

const HASH_PREFIXES: Readonly<Record<SetupLink["kind"], string>> = {
  setup: "#setup=",
  check: "#setup-check=",
};

export const setupLinkPage = ({ kind, payload }: SetupLink): string =>
  `options.html${HASH_PREFIXES[kind]}${payload}`;

export const requestedSetupLinkOf = (hash: string): SetupLink | null => {
  for (const kind of ["setup", "check"] as const) {
    const prefix = HASH_PREFIXES[kind];
    if (hash.startsWith(prefix))
      return { kind, payload: hash.slice(prefix.length) };
  }
  return null;
};

export const setupLinkSectionOf = ({
  kind,
  payload,
}: SetupLink): Extract<OptionsSectionId, "organization" | "providers"> => {
  if (kind === "check") return "organization";
  const parsed = parseSetupPayload(payload);
  return parsed.ok && "portal" in parsed ? "providers" : "organization";
};
