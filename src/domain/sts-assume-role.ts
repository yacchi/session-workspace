export const STS_API_VERSION = "2011-06-15";
export const MIN_ASSUME_ROLE_SECONDS = 900;
export const MAX_ASSUME_ROLE_SECONDS = 43200;
export const DEFAULT_ASSUME_ROLE_SECONDS = 3600;

export const GLOBAL_STS_SIGNING_REGION = "us-east-1";

export const stsEndpoint = (region: string): string =>
  /^[a-z0-9-]{1,32}$/.test(region)
    ? `https://sts.${region}.amazonaws.com/`
    : "https://sts.amazonaws.com/";

export const roleArnFor = (
  accountRef: string,
  roleName: string,
): string | null =>
  /^\d{12}$/.test(accountRef) &&
  roleName.length > 0 &&
  roleName.length <= 200 &&
  !roleName.startsWith("/") &&
  /^[\w+=,.@/-]+$/.test(roleName)
    ? `arn:aws:iam::${accountRef}:role/${roleName}`
    : null;

export const boundedSessionName = (value: string | null): string => {
  const cleaned = (value ?? "").replace(/[^\w+=,.@-]/g, "-").slice(0, 64);
  return cleaned.length > 0 ? cleaned : "session-workspace";
};

export const buildAssumeRoleBody = (input: {
  roleArn: string;
  roleSessionName: string;
  durationSeconds?: number;
}): string =>
  new URLSearchParams({
    Action: "AssumeRole",
    Version: STS_API_VERSION,
    RoleArn: input.roleArn,
    RoleSessionName: boundedSessionName(input.roleSessionName),
    DurationSeconds: String(
      Math.min(
        MAX_ASSUME_ROLE_SECONDS,
        Math.max(
          MIN_ASSUME_ROLE_SECONDS,
          Math.trunc(input.durationSeconds ?? DEFAULT_ASSUME_ROLE_SECONDS),
        ),
      ),
    ),
  }).toString();

export interface AssumedCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken: string;
  expiresAt: number;
}

const field = (xml: string, name: string): string | null => {
  const match = new RegExp(`<${name}>([^<]{1,4096})</${name}>`).exec(xml);
  return match ? match[1] : null;
};

export const readAssumeRoleResponse = (
  xml: unknown,
): AssumedCredentials | null => {
  if (typeof xml !== "string" || xml.length === 0 || xml.length > 65536)
    return null;
  const accessKeyId = field(xml, "AccessKeyId");
  const secretAccessKey = field(xml, "SecretAccessKey");
  const sessionToken = field(xml, "SessionToken");
  const expiration = field(xml, "Expiration");
  if (!accessKeyId || !secretAccessKey || !sessionToken) return null;
  const expiresAt = expiration ? Date.parse(expiration) : Number.NaN;
  return {
    accessKeyId,
    secretAccessKey,
    sessionToken,
    expiresAt: Number.isFinite(expiresAt) ? expiresAt : 0,
  };
};

export const readAssumeRoleError = (xml: unknown): string | null => {
  if (typeof xml !== "string") return null;
  const code = field(xml, "Code");
  return code && /^[A-Za-z]{1,64}$/.test(code) ? code : null;
};

export const buildCallerIdentityBody = (): string =>
  new URLSearchParams({
    Action: "GetCallerIdentity",
    Version: STS_API_VERSION,
  }).toString();

export const readCallerIdentityArn = (xml: unknown): string | null =>
  typeof xml === "string" && xml.length > 0 && xml.length <= 65536
    ? field(xml, "Arn")
    : null;
