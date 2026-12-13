export type IamName =
  | {
      kind: "role-arn";
      partition: string;
      accountId: string;
      path: string;
      roleName: string;
      permissionSet: string | null;
    }
  | {
      kind: "assumed-role-arn";
      partition: string;
      accountId: string;
      roleName: string;
      sessionName: string;
      permissionSet: string | null;
    }
  | {
      kind: "reserved-role-name";
      roleName: string;
      permissionSet: string;
    };

const ROLE_ARN = /^arn:([a-z0-9-]+):iam::(\d{12}):role\/(\S+)$/;
const ASSUMED_ROLE_ARN =
  /^arn:([a-z0-9-]+):sts::(\d{12}):assumed-role\/([^/]+)\/(.+)$/;
const RESERVED_ROLE_NAME = /^AWSReservedSSO_(.+)_[0-9a-f]{16}$/;

const permissionSetOf = (roleName: string): string | null =>
  RESERVED_ROLE_NAME.exec(roleName)?.[1] ?? null;

const reservedRoleNameOf = (text: string): IamName | null => {
  const permissionSet = permissionSetOf(text);
  return permissionSet === null
    ? null
    : { kind: "reserved-role-name", roleName: text, permissionSet };
};

export const parseIamName = (text: string): IamName | null => {
  const trimmed = text.trim();
  const roleArn = ROLE_ARN.exec(trimmed);
  if (roleArn) {
    const segments = roleArn[3].split("/");
    if (segments.some((segment) => segment === "")) return null;
    const roleName = segments[segments.length - 1];
    return {
      kind: "role-arn",
      partition: roleArn[1],
      accountId: roleArn[2],
      path: `/${segments
        .slice(0, -1)
        .map((segment) => `${segment}/`)
        .join("")}`,
      roleName,
      permissionSet: permissionSetOf(roleName),
    };
  }
  const assumed = ASSUMED_ROLE_ARN.exec(trimmed);
  if (assumed)
    return {
      kind: "assumed-role-arn",
      partition: assumed[1],
      accountId: assumed[2],
      roleName: assumed[3],
      sessionName: assumed[4],
      permissionSet: permissionSetOf(assumed[3]),
    };
  return reservedRoleNameOf(trimmed);
};

export const stripReservedRoleName = (name: string): string => {
  if (name !== name.trim()) return name;
  const parsed = parseIamName(name);
  return parsed?.kind === "reserved-role-name" ? parsed.permissionSet : name;
};
