export const TAB_GROUP_COLORS = [
  "grey",
  "blue",
  "red",
  "yellow",
  "green",
  "pink",
  "purple",
  "cyan",
  "orange",
] as const;

export type TabGroupColor = (typeof TAB_GROUP_COLORS)[number];

export const MAX_TAB_GROUP_TITLE = 32;

export interface AccountNaming {
  namesWritten: ReadonlyArray<string | null>;
  accountAlias: string | null;
}

export const accountNameFor = (account: AccountNaming): string | null => {
  const written = new Set(
    account.namesWritten
      .map((name) => name?.trim())
      .filter((name): name is string => Boolean(name)),
  );
  const chosen =
    written.size === 1
      ? [...written][0]
      : written.size === 0
        ? account.accountAlias?.trim()
        : undefined;
  return chosen && chosen.length > 0 ? chosen : null;
};

const commonAffixes = (
  names: ReadonlyArray<string>,
): { prefix: string; suffix: string } => {
  if (names.length < 2) return { prefix: "", suffix: "" };
  let prefix = names[0];
  let suffix = names[0];
  for (const name of names.slice(1)) {
    while (prefix.length > 0 && !name.startsWith(prefix))
      prefix = prefix.slice(0, -1);
    while (suffix.length > 0 && !name.endsWith(suffix))
      suffix = suffix.slice(1);
  }
  const fits = (a: string, b: string) =>
    names.every((name) => name.length > a.length + b.length);
  for (const pair of [
    { prefix, suffix },
    { prefix, suffix: "" },
    { prefix: "", suffix },
  ])
    if (fits(pair.prefix, pair.suffix)) return pair;
  return { prefix: "", suffix: "" };
};

export const uniqueTabGroupTitles = (
  names: ReadonlyArray<string>,
): Map<string, string> => {
  const distinct = [...new Set(names.map((name) => name.trim()))].filter(
    (name) => name.length > 0,
  );
  const { prefix, suffix } = commonAffixes(distinct);
  const titles = new Map<string, string>();
  const taken = new Set<string>();
  for (const name of distinct) {
    const stripped = name.slice(
      prefix.length,
      suffix.length > 0 ? -suffix.length : undefined,
    );
    const cut = shortenTabGroupTitle(stripped);
    titles.set(name, taken.has(cut) ? stripped : cut);
    taken.add(cut);
  }
  return titles;
};

export const shortenTabGroupTitle = (value: string): string => {
  const trimmed = value.trim();
  return trimmed.length <= MAX_TAB_GROUP_TITLE
    ? trimmed
    : `${trimmed.slice(0, MAX_TAB_GROUP_TITLE - 1)}…`;
};

export const tabGroupColorFor = (title: string): TabGroupColor => {
  let hash = 0x811c9dc5;
  for (let index = 0; index < title.length; index += 1)
    hash = Math.imul(hash ^ title.charCodeAt(index), 16777619);
  return TAB_GROUP_COLORS[(hash >>> 0) % TAB_GROUP_COLORS.length];
};

export interface TabGroupPlacement {
  currentTitle: string | null;
  wantedTitle: string | null;
  ours?: ReadonlySet<string>;
}

export type TabGroupAction = "leave-alone" | "join";

export type TabGroupOutcome =
  | {
      placed: true;
      created: boolean;
      moved: boolean;
    }
  | {
      placed: false;
      reason:
        | "not-enabled"
        | "not-a-session-tab"
        | "session-unnamed"
        | "account-unnamed"
        | "tab-gone"
        | "already-filed"
        | "in-another-group"
        | "refused";
    };

export const tabGroupAction = (
  placement: TabGroupPlacement,
): TabGroupAction => {
  const { currentTitle, wantedTitle } = placement;
  if (wantedTitle === null) return "leave-alone";
  if (currentTitle === null) return "join";
  if (currentTitle === wantedTitle) return "leave-alone";
  return placement.ours?.has(currentTitle) ? "join" : "leave-alone";
};
