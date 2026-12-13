export type KeySpec<T extends object> = {
  [K in keyof Required<T>]: K extends OptionalKeys<T> ? "optional" : "required";
};

type OptionalKeys<T> = {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  [K in keyof T]-?: {} extends Pick<T, K> ? K : never;
}[keyof T];

export interface KeyList {
  readonly required: readonly string[];
  readonly optional: readonly string[];
}

export const keysOf = <T extends object>(spec: KeySpec<T>): KeyList => {
  const required: string[] = [];
  const optional: string[] = [];
  for (const [key, kind] of Object.entries(spec))
    (kind === "optional" ? optional : required).push(key);
  return { required, optional };
};

export const hasExactKeys = (
  value: Record<string, unknown>,
  keys: KeyList,
): boolean =>
  keys.required.every((key) => key in value) &&
  Object.keys(value).every(
    (key) => keys.required.includes(key) || keys.optional.includes(key),
  );

export const membersOf = <T extends string>(
  spec: Record<T, true>,
): readonly T[] => Object.keys(spec) as T[];
