import { MANUAL_PROVIDER_ID } from "./provider-integration";

export const profileSpaceOf = (
  values: Readonly<Record<string, string | undefined>>,
): string | null => {
  const space = values.sws_source?.trim() ?? "";
  return space === "" || space === MANUAL_PROVIDER_ID ? null : space;
};

export const freeSpaceQualifiedName = (
  name: string,
  space: string,
  taken: ReadonlySet<string>,
): string => {
  let candidate = `${name}@${space}`;
  while (taken.has(candidate)) {
    candidate = `${candidate}@${space}`;
  }
  return candidate;
};
