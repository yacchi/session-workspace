import {
  isAccessAttributeKey,
  type SignedInUser,
} from "./identity-center-authorization";
import { isExactS3Key } from "./s3-configuration";

export const S3_KEY_VARIABLE_FAILURE_CODES = [
  "S3_KEY_VARIABLE_UNKNOWN",
  "S3_KEY_VARIABLE_MISSING",
  "S3_KEY_VARIABLE_INVALID",
] as const;
export type S3KeyVariableFailureCode =
  (typeof S3_KEY_VARIABLE_FAILURE_CODES)[number];

export type S3KeyIdentity = Pick<
  SignedInUser,
  "email" | "subject" | "awsAccessAttributes"
>;

export interface S3KeyVariable {
  token: string;
  value: string;
}

const TOKEN_PATTERN = /\{([^{}]*)\}/g;
const ATTRIBUTE_PREFIX = "sso_attr:";
const FORBIDDEN_VALUE_CHARACTERS = ["/", "{", "}", "*", "?"];

export const s3KeyHasVariables = (key: string): boolean =>
  key.includes("{") || key.includes("}");

const isKnownInner = (inner: string): boolean =>
  inner === "sso_user_name" ||
  inner === "sso_email" ||
  (inner.startsWith(ATTRIBUTE_PREFIX) &&
    isAccessAttributeKey(inner.slice(ATTRIBUTE_PREFIX.length)));

export const invalidS3KeyVariable = (key: string): string | null => {
  let i = 0;
  while (i < key.length) {
    if (key[i] === "}") return "}";
    if (key[i] === "{") {
      let j = i + 1;
      while (j < key.length && key[j] !== "{" && key[j] !== "}") j += 1;
      if (j === key.length) return key.slice(i);
      if (key[j] === "{") return key.slice(i, j);
      if (!isKnownInner(key.slice(i + 1, j))) return key.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    i += 1;
  }
  return null;
};

const variableValue = (
  inner: string,
  identity: S3KeyIdentity,
): string | null | undefined => {
  if (inner === "sso_user_name") return identity.subject;
  if (inner === "sso_email") return identity.email;
  const attributes = identity.awsAccessAttributes;
  const name = inner.slice(ATTRIBUTE_PREFIX.length);
  return attributes && Object.hasOwn(attributes, name)
    ? attributes[name]
    : undefined;
};

const isUsableValue = (value: string): boolean =>
  value !== "." &&
  value !== ".." &&
  !FORBIDDEN_VALUE_CHARACTERS.some((character) => value.includes(character)) &&
  ![...value].some((character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127;
  });

export const resolveS3KeyTemplate = (
  key: string,
  identity: S3KeyIdentity | null,
):
  | { ok: true; key: string }
  | { ok: false; code: S3KeyVariableFailureCode } => {
  if (!s3KeyHasVariables(key)) return { ok: true, key };
  if (invalidS3KeyVariable(key) !== null)
    return { ok: false, code: "S3_KEY_VARIABLE_UNKNOWN" };
  const tokens = [...key.matchAll(TOKEN_PATTERN)];
  if (identity === null) return { ok: false, code: "S3_KEY_VARIABLE_MISSING" };
  const values = tokens.map((token) => variableValue(token[1], identity));
  if (
    values.some(
      (value) => value === undefined || value === null || value === "",
    )
  )
    return { ok: false, code: "S3_KEY_VARIABLE_MISSING" };
  if (values.some((value) => !isUsableValue(value as string)))
    return { ok: false, code: "S3_KEY_VARIABLE_INVALID" };
  const resolved = key.replace(
    TOKEN_PATTERN,
    (_, inner: string) => variableValue(inner, identity) ?? "",
  );
  return isExactS3Key(resolved)
    ? { ok: true, key: resolved }
    : { ok: false, code: "S3_KEY_VARIABLE_INVALID" };
};

export const s3KeyVariablesOf = (
  identity: S3KeyIdentity | null | undefined,
): S3KeyVariable[] => {
  if (!identity) return [];
  const inners = [
    ...(identity.subject !== undefined ? ["sso_user_name"] : []),
    ...(identity.email !== null ? ["sso_email"] : []),
    ...Object.keys(identity.awsAccessAttributes ?? {})
      .sort()
      .map((name) => `${ATTRIBUTE_PREFIX}${name}`),
  ];
  return inners.flatMap((inner) => {
    const value = variableValue(inner, identity);
    return typeof value === "string" && value !== "" && isUsableValue(value)
      ? [{ token: `{${inner}}`, value }]
      : [];
  });
};
