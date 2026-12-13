export const isSupportedSwitchRoleUrl = (value: string | URL): boolean => {
  try {
    if (
      typeof value === "string" &&
      /^https:\/\/signin\.aws\.amazon\.com:\d+(?:\/|$)/i.test(value)
    )
      return false;
    const url = typeof value === "string" ? new URL(value) : value;
    return (
      url.protocol === "https:" &&
      url.hostname === "signin.aws.amazon.com" &&
      !url.username &&
      !url.password &&
      !url.port &&
      url.pathname === "/switchrole"
    );
  } catch {
    return false;
  }
};

export const isSupportedOfficialRoleLinkUrl = (
  value: string | URL,
): boolean => {
  if (!isSupportedSwitchRoleUrl(value)) return false;
  try {
    const url =
      typeof value === "string" ? new URL(value) : new URL(value.href);
    const entries = [...url.searchParams.entries()];
    if (
      url.hash ||
      entries.length !== 2 ||
      entries[0]?.[0] !== "account" ||
      entries[1]?.[0] !== "roleName"
    )
      return false;
    const accountRef = entries[0][1];
    const roleName = entries[1][1];
    if (
      accountRef.length === 0 ||
      accountRef.length > 120 ||
      roleName.length === 0 ||
      roleName.length > 200
    )
      return false;
    const canonical = new URL("https://signin.aws.amazon.com/switchrole");
    canonical.searchParams.set("account", accountRef);
    canonical.searchParams.set("roleName", roleName);
    return url.href === canonical.href;
  } catch {
    return false;
  }
};
