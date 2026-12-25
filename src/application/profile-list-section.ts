import type { ActiveConfiguration } from "./configuration-service";
import { applyProfileRowColor } from "./profile-row-color";
import { popupCopy } from "./popup-localization";
import {
  boundedText as bounded,
  compactRemaining,
  remainingSpan,
} from "./provider-ui";
import { lifecycleCopy } from "./lifecycle-view-controller";
import {
  sessionViewLabelOf,
  type SessionViewCommand,
  type SessionViewRow,
} from "../shared/session-view-messages";
import {
  describeAbsence,
  failedRead,
  loaded,
  unread,
  type ReadState,
} from "../domain/read-state";
import {
  DEFAULT_PROFILE_ORDER,
  orderProfileNames,
  type ProfileOrder,
} from "../domain/profile-order";
import {
  EMPTY_PROFILE_USAGE,
  type ProfileUsage,
} from "../domain/profile-usage";
import {
  matchFields,
  queryTokens,
  type FieldsMatch,
  type MatchField,
} from "../domain/fuzzy-match";
import type { Locale } from "../domain/locale";
import { enterableNow } from "../domain/session-route";
import {
  listedProfileOf,
  profileLabelOf,
  visibleNamesAmong,
  type ViewHookInput,
} from "../domain/view-hooks";
import type { TagRule } from "../domain/ui-settings";
import {
  includeIndex,
  rowOffsets,
  scrollTopToReveal,
  visibleRange,
  type WindowRange,
} from "./virtual-window";

export const LIST_ROW_HEIGHT_PX = 40;
export const LIST_HEADING_HEIGHT_PX = 30;
export const MOVED_ROW_PRESS_GUARD_MS = 500;

export interface ProfileListSectionDeps {
  document: Document;
  locale: () => Locale;
  onSwitch: (profileName: string) => void;
  onEnterSession?: (identitySlotKey: string) => void;
  onSignOut?: (row: SessionViewRow, command: SessionViewCommand) => void;
  onClearTagFilter?: () => void;
  viewport?: HTMLElement;
}

export interface ProfileListSection {
  list: HTMLUListElement;
  setActive(value: ActiveConfiguration | null): void;
  setUnreadable(code: string): void;
  setQuery(query: string): void;
  setCurrentAccount(account: string | null): void;
  setOrder(order: ProfileOrder): void;
  setTagRules(rules: readonly TagRule[]): void;
  setTagFilter(tags: readonly string[]): void;
  setDeadEnd(accountId: string | null, active: boolean): void;
  setUsage(usage: ProfileUsage): void;
  setVisibleProfiles(value: readonly string[] | null | "pending"): void;
  setHere(identitySlotKey: string | null): void;
  setSessions(sessions: readonly SessionViewRow[] | null): void;
  moveSelection(delta: number): string | null;
  selectedRowId(): string | null;
  activateSelected(): boolean;
  render(): void;
  hookInput(): ViewHookInput | null;
}

const FIELD_WEIGHTS = [1, 0.95, 0.85, 0.9, 0.8];

export const accountFilterOf = (
  profilesByName: Readonly<Record<string, { readonly accountRef: string }>>,
  accountId: string | null,
): string | null =>
  accountId !== null &&
  Object.values(profilesByName).some(
    (profile) => profile.accountRef === accountId,
  )
    ? accountId
    : null;

export const accountIsConfigured = (
  profilesByName: Readonly<Record<string, { readonly accountRef: string }>>,
  accountId: string | null,
): boolean =>
  accountId === null || accountFilterOf(profilesByName, accountId) !== null;

const profileFields = (
  name: string,
  config: ActiveConfiguration,
): MatchField[] => {
  const profile = config.graph.profilesByName[name];
  const parts = profile
    ? [
        profileLabelOf(profile),
        profile.roleName,
        profile.accountRef,
        profile.profileName,
        profile.tags.join(" "),
      ]
    : ["", "", "", "", ""];
  return parts.map((value, index) => ({
    text: index < 4 ? bounded(value, 120) : value,
    weight: FIELD_WEIGHTS[index],
  }));
};

const appendMarked = (
  document: Document,
  parent: HTMLElement,
  text: string,
  indices: readonly number[],
): void => {
  const marked = new Set(indices);
  let run = "";
  let runMarked = false;
  const flush = (): void => {
    if (run === "") return;
    if (runMarked) {
      const mark = document.createElement("span");
      mark.className = "match";
      mark.textContent = run;
      parent.append(mark);
    } else parent.append(document.createTextNode(run));
    run = "";
  };
  for (let index = 0; index < text.length; index++) {
    const isMarked = marked.has(index);
    if (isMarked !== runMarked) {
      flush();
      runMarked = isMarked;
    }
    run += text[index];
  }
  flush();
};

export const createProfileListSection = (
  deps: ProfileListSectionDeps,
): ProfileListSection => {
  const { document, viewport } = deps;
  const copy = () => popupCopy(deps.locale());

  const list = document.createElement("ul");
  list.setAttribute("aria-live", "polite");

  let known: ActiveConfiguration | null = null;
  let state: ReadState<ActiveConfiguration | null> = unread();
  let selected: string | null = null;
  let selectedName: string | null = null;
  let query = "";
  let order: ProfileOrder = DEFAULT_PROFILE_ORDER;
  let tagRules: readonly Pick<TagRule, "tag" | "listed">[] = [];
  let tagFilter: readonly string[] = [];
  let deadEnd: { accountId: string | null } | null = null;
  let usage: ProfileUsage = EMPTY_PROFILE_USAGE;
  let visible: readonly string[] | null | "pending" = null;
  let currentAccount: string | null = null;
  let running = new Set<string>();
  let sessions: readonly SessionViewRow[] = [];
  let here: string | null = null;
  let rendered: string[] = [];
  let view: ListView | null = null;
  let painted: WindowRange | null = null;
  let drawn: {
    key: string;
    part: "row" | "sign-out";
    button: HTMLButtonElement;
  }[] = [];
  let drawnAs = "";
  let arrived = false;
  let renderedQuery = "";
  const movedAt = new Map<string, number>();

  const pressedWhereAnotherRowWas = (
    key: string,
    event: MouseEvent | undefined,
  ): boolean =>
    (event?.detail ?? 0) > 0 &&
    Date.now() - (movedAt.get(key) ?? -Infinity) < MOVED_ROW_PRESS_GUARD_MS;

  const profileKey = (name: string): string => `p:${name}`;
  const sessionKey = (slot: string): string => `s:${slot}`;

  const appendHeading = (title: string): void => {
    const group = document.createElement("li");
    group.className = "profile-group";
    group.style.setProperty("height", `${LIST_HEADING_HEIGHT_PX}px`);
    group.setAttribute("role", "presentation");
    group.textContent = title;
    list.append(group);
  };

  interface SessionRow {
    action: SessionViewRow;
    depth: number;
    attached: boolean;
  }

  type ListRow =
    | { kind: "heading"; title: string }
    | { kind: "session"; key: string; index: number; session: SessionRow }
    | { kind: "profile"; key: string; index: number; name: string }
    | { kind: "notice"; text: string };
  interface ListView {
    active: ActiveConfiguration;
    matches: ReadonlyMap<string, FieldsMatch>;
    rows: ListRow[];
    offsets: number[];
    positions: ReadonlyMap<string, number>;
  }

  const orderedSessions = (): SessionRow[] => {
    const open = sessions.filter((row) => row.status === "active");
    const here = new Set(open.map((row) => row.rowId));
    const childrenOf = new Map<string, SessionViewRow[]>();
    for (const row of open) {
      const parent = row.parent?.identitySlotKey;
      const bucket = parent && here.has(parent) ? parent : "";
      childrenOf.set(bucket, [...(childrenOf.get(bucket) ?? []), row]);
    }
    const rows: SessionRow[] = [];
    const walk = (parent: string, depth: number): void => {
      for (const row of childrenOf.get(parent) ?? []) {
        const at = parent === "" ? row.depth : depth;
        rows.push({ action: row, depth: at, attached: parent !== "" });
        walk(row.rowId, at + 1);
      }
    };
    walk("", 0);
    return rows;
  };

  const signOutOf = (row: SessionViewRow): SessionViewCommand | undefined =>
    row.commands.find((command) => command.kind === "START_SIGN_OUT");

  const sessionFaceOf = (action: SessionViewRow) => {
    const namedBy = action.profileName ?? action.entryProfileName;
    const profileOfRow = namedBy
      ? known?.graph.profilesByName[namedBy]
      : undefined;
    return {
      namedBy,
      color: profileOfRow?.color ?? null,
      label: profileOfRow
        ? profileLabelOf(profileOfRow)
        : sessionViewLabelOf(action),
      remaining:
        action.expiresAt === null
          ? null
          : {
              text: compactRemaining(action.expiresAt),
              title: copy().sessionRemaining(
                remainingSpan(action.expiresAt, deps.locale()),
              ),
            },
    };
  };

  const appendSessionRow = (row: SessionRow, index: number): void => {
    const text = copy();
    const { action } = row;
    const key = sessionKey(action.rowId);
    const { namedBy, color, label, remaining } = sessionFaceOf(action);
    const inferred =
      action.profileName === null && action.entryProfileName !== null;
    const item = document.createElement("li");
    item.className = "session-item";
    item.style.setProperty("height", `${LIST_ROW_HEIGHT_PX}px`);
    if (row.depth > 0) item.style.marginInlineStart = `${row.depth * 0.9}rem`;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "profile session-row";
    button.setAttribute("aria-pressed", String(selected === key));
    button.setAttribute("aria-selected", String(selected === key));
    if (namedBy) button.dataset.profileName = namedBy;
    if (inferred) button.dataset.inferredProfile = "true";
    button.id = `profile-row-${index}`;
    if (selected === key) button.classList.add("selected");
    applyProfileRowColor(button, color);
    const name = document.createElement("span");
    name.className = "session-name";
    name.textContent = bounded(label, 120);
    button.append(name);
    if (inferred) {
      const mark = document.createElement("span");
      mark.className = "session-inferred";
      mark.textContent = text.sessionInferredProfile;
      mark.title = text.sessionInferredProfileHelp;
      button.append(mark);
    }
    if (action.rowId === here) {
      const mark = document.createElement("span");
      mark.className = "profile-in-use";
      mark.textContent = text.sessionHere;
      button.append(mark);
    }
    if (remaining !== null) {
      const left = document.createElement("span");
      left.className = "profile-remaining";
      left.textContent = remaining.text;
      left.title = remaining.title;
      button.append(left);
    }
    button.setAttribute(
      "aria-label",
      namedBy
        ? text.switchProfile(bounded(label, 120))
        : text.enterSession(bounded(label, 120)),
    );
    const profileName = action.entryProfileName;
    button.addEventListener("click", (event?: MouseEvent) => {
      if (pressedWhereAnotherRowWas(key, event)) return;
      select(key);
      render();
      if (profileName) deps.onSwitch(profileName);
      else deps.onEnterSession?.(action.rowId);
    });
    if (row.depth > 0) {
      const branch = document.createElement("span");
      branch.className = row.attached
        ? "session-branch"
        : "session-branch session-branch-detached";
      branch.textContent = row.attached ? "\u2514" : "\u2574";
      branch.setAttribute("aria-hidden", "true");
      if (!row.attached) branch.title = text.sessionParentClosed;
      item.append(branch);
    }
    item.append(button);
    drawn.push({ key, part: "row", button });
    if (signOutOf(action) && deps.onSignOut) {
      const onSignOut = deps.onSignOut;
      const leave = document.createElement("button");
      leave.type = "button";
      leave.className = "session-sign-out";
      leave.setAttribute("aria-label", lifecycleCopy(deps.locale()).signOut);
      leave.addEventListener("click", (event?: MouseEvent) => {
        event?.stopPropagation();
        if (pressedWhereAnotherRowWas(key, event)) return;
        const row = sessions.find((item) => item.rowId === action.rowId);
        const command = row && signOutOf(row);
        if (command) onSignOut(row, command);
      });
      item.append(leave);
      drawn.push({ key, part: "sign-out", button: leave });
    }
    list.append(item);
  };

  const profileOfKey = (key: string): string | null => {
    if (key.startsWith("p:")) return key.slice(2);
    const slot = key.slice(2);
    const row = sessions.find((item) => item.rowId === slot);
    return row?.profileName ?? row?.entryProfileName ?? null;
  };

  const select = (key: string | null): void => {
    selected = key;
    selectedName = key === null ? null : profileOfKey(key);
  };

  const relocated = (key: string, name: string | null): string | null => {
    if (rendered.includes(key)) return key;
    if (name === null) return null;
    return rendered.find((other) => profileOfKey(other) === name) ?? null;
  };

  const focusedEntry = () =>
    drawn.find((entry) => entry.button === document.activeElement);
  const focusedKey = (): string | null => {
    const entry = focusedEntry();
    return entry
      ? relocated(entry.key, entry.button.dataset.profileName ?? null)
      : null;
  };

  const appendProfileRow = (
    name: string,
    index: number,
    active: ActiveConfiguration,
    matches: ReadonlyMap<string, FieldsMatch>,
  ): void => {
    const text = copy();
    const profile = active.graph.profilesByName[name];
    const key = profileKey(name);
    const item = document.createElement("li");
    item.style.setProperty("height", `${LIST_ROW_HEIGHT_PX}px`);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "profile";
    button.setAttribute("aria-pressed", String(selected === key));
    button.setAttribute("aria-selected", String(selected === key));
    button.dataset.profileName = name;
    button.id = `profile-row-${index}`;
    applyProfileRowColor(button, profile.color);
    if (selected === key) button.classList.add("selected");
    const fields = profileFields(name, active);
    const landed = matches.get(name)?.indicesByField ?? [];
    button.textContent = "";
    appendMarked(document, button, fields[0].text, landed[0] ?? []);
    button.setAttribute(
      "aria-label",
      text.switchProfile(bounded(profile.profileName, 120)),
    );
    button.addEventListener("click", (event?: MouseEvent) => {
      if (pressedWhereAnotherRowWas(key, event)) return;
      select(key);
      render();
      deps.onSwitch(name);
    });
    item.append(button);
    drawn.push({ key, part: "row", button });
    list.append(item);
  };

  const appendNoticeRow = (text: string): void => {
    const item = document.createElement("li");
    item.style.setProperty("height", `${LIST_ROW_HEIGHT_PX}px`);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "profile profile-notice";
    button.textContent = text;
    button.addEventListener("click", () => {
      deps.onClearTagFilter?.();
    });
    item.append(button);
    drawn.push({ key: "notice", part: "row", button });
    list.append(item);
  };

  const windowOf = (
    current: ListView,
    top = viewport?.scrollTop ?? 0,
  ): WindowRange => {
    const base = visibleRange(
      current.offsets,
      top,
      viewport?.clientHeight ?? 0,
    );
    return includeIndex(
      base,
      selected === null ? null : (current.positions.get(selected) ?? null),
      current.rows.length,
    );
  };

  const faceOf = (row: ListRow, current: ListView): unknown[] => {
    if (row.kind === "heading") return [row.title];
    if (row.kind === "notice") return [row.text];
    if (row.kind === "profile") {
      const profile = current.active.graph.profilesByName[row.name];
      return [
        row.key,
        row.index,
        profileLabelOf(profile),
        profile.profileName,
        profile.color,
        current.matches.get(row.name)?.indicesByField[0],
      ];
    }
    const { action, depth, attached } = row.session;
    return [
      row.key,
      row.index,
      depth,
      attached,
      sessionFaceOf(action),
      action.profileName,
      action.entryProfileName,
      action.rowId === here,
      signOutOf(action) !== undefined,
    ];
  };

  const paint = (current: ListView, range: WindowRange): void => {
    painted = range;
    const next = JSON.stringify([
      deps.locale(),
      selected,
      current.offsets[range.start],
      current.offsets[range.end],
      current.offsets[current.rows.length],
      current.rows
        .slice(range.start, range.end)
        .map((row) => faceOf(row, current)),
    ]);
    if (next === drawnAs) return;
    drawnAs = next;
    const focused = focusedEntry();
    const focusOn = focusedKey() ?? focused?.key;
    drawn = [];
    list.replaceChildren();
    list.style.setProperty("padding-top", `${current.offsets[range.start]}px`);
    list.style.setProperty(
      "padding-bottom",
      `${current.offsets[current.rows.length] - current.offsets[range.end]}px`,
    );
    for (let position = range.start; position < range.end; position += 1) {
      const row = current.rows[position];
      if (row.kind === "heading") {
        appendHeading(row.title);
      } else if (row.kind === "session") {
        appendSessionRow(row.session, row.index);
      } else if (row.kind === "notice") {
        appendNoticeRow(row.text);
      } else {
        appendProfileRow(row.name, row.index, current.active, current.matches);
      }
    }
    if (focused)
      drawn
        .find((entry) => entry.key === focusOn && entry.part === focused.part)
        ?.button.focus({ preventScroll: true });
  };

  const anchoredTop = (from: ListView, to: ListView): number => {
    const top = viewport?.scrollTop ?? 0;
    if (top <= 0) return top;
    const bottom = top + (viewport?.clientHeight ?? 0);
    for (const [position, row] of from.rows.entries()) {
      if (from.offsets[position + 1] <= top) continue;
      if (from.offsets[position] >= bottom) break;
      const at = "key" in row ? to.positions.get(row.key) : undefined;
      if (at !== undefined)
        return Math.max(0, to.offsets[at] + top - from.offsets[position]);
    }
    return top;
  };

  const rowsMoved = (
    from: ListView,
    fromTop: number,
    to: ListView,
    toTop: number,
  ): string[] =>
    [...to.positions]
      .filter(([key, position]) => {
        const before = from.positions.get(key);
        return (
          before === undefined ||
          from.offsets[before] - fromTop !== to.offsets[position] - toTop
        );
      })
      .map(([key]) => key);

  const showAbsence = (message: string): void => {
    select(null);
    rendered = [];
    view = null;
    if (drawnAs === message) return;
    drawnAs = message;
    drawn = [];
    list.replaceChildren();
    list.style.removeProperty("padding-top");
    list.style.removeProperty("padding-bottom");
    list.textContent = message;
  };

  const render = (): void => {
    const text = copy();
    const previous = arrived ? view : null;
    const shown = view;
    const shownTop = viewport?.scrollTop ?? 0;
    arrived = false;
    list.setAttribute("aria-label", text.initialSelection);
    const searched = query !== renderedQuery;
    if (searched) {
      renderedQuery = query;
      if (viewport) {
        viewport.scrollTop = 0;
      }
    }
    if (!known || known.graph.entryProfileNames.length === 0) {
      const absence = describeAbsence(
        state,
        {
          loading: text.configurationLoading,
          unreadable: text.configurationUnreadable,
          empty: text.pasteConfiguration,
        },
        (value) => value === null || value.graph.entryProfileNames.length === 0,
      );
      showAbsence(absence?.text ?? "");
      return;
    }
    const active = known;
    if (visible === "pending") {
      showAbsence(text.configurationLoading);
      return;
    }
    const chosen = Array.isArray(visible)
      ? visibleNamesAmong(visible, active.graph.entryProfileNames)
      : orderProfileNames(active.graph.entryProfileNames, order, {
          profilesByName: active.graph.profilesByName,
          usage,
        });
    const hooked = Array.isArray(visible);
    const requiredTags = hooked ? [] : tagFilter;
    const searchOnlyTags = new Set(
      hooked
        ? []
        : tagRules
            .filter((rule) => rule.listed === "search")
            .map((rule) => rule.tag),
    );
    const tokens = queryTokens(query);
    const narrowed = tokens.length > 0 || requiredTags.length > 0;
    const showSessions = tokens.length === 0 && deadEnd === null;
    const linked = deadEnd?.accountId ?? null;
    const carriesTags = (name: string): boolean =>
      requiredTags.every(
        (tag) => active.graph.profilesByName[name]?.tags.includes(tag) ?? false,
      );
    const accountScope = accountFilterOf(active.graph.profilesByName, linked);
    const carriesAccount = (name: string): boolean =>
      accountScope === null ||
      active.graph.profilesByName[name]?.accountRef === accountScope;
    const matches = new Map<string, FieldsMatch>();
    let names: string[] = [];
    let carried = 0;
    let outside = 0;
    for (const name of chosen) {
      if (!enterableNow(active.graph, name, running)) continue;
      if (!carriesAccount(name)) continue;
      if (!carriesTags(name)) {
        if (
          tokens.length > 0 &&
          active.graph.profilesByName[name] &&
          matchFields(profileFields(name, active), tokens) !== null
        )
          outside += 1;
        continue;
      }
      carried += 1;
      const match = matchFields(profileFields(name, active), tokens);
      if (match === null) continue;
      matches.set(name, match);
      names.push(name);
    }
    if (tokens.length) {
      const position = new Map(chosen.map((name, index) => [name, index]));
      names.sort(
        (left, right) =>
          (matches.get(right)?.score ?? 0) - (matches.get(left)?.score ?? 0) ||
          (position.get(left) ?? 0) - (position.get(right) ?? 0),
      );
    }
    if (showSessions) names = names.filter((name) => !running.has(name));
    let hiddenCount = 0;
    if (!narrowed && searchOnlyTags.size) {
      names = names.filter((name) => {
        const profile = active.graph.profilesByName[name];
        if (
          !profile ||
          (currentAccount !== null && profile.accountRef === currentAccount) ||
          !profile.tags.some((tag) => searchOnlyTags.has(tag))
        )
          return true;
        hiddenCount += 1;
        return false;
      });
    }
    const anchor = linked ?? currentAccount;
    const groups = hooked
      ? [names]
      : tokens.length || !anchor
        ? [names]
        : [
            names.filter(
              (name) =>
                active.graph.profilesByName[name]?.accountRef === anchor,
            ),
            names.filter(
              (name) =>
                active.graph.profilesByName[name]?.accountRef !== anchor,
            ),
          ];
    const grouped = groups
      .map((group) =>
        group.filter((name) => !!active.graph.profilesByName[name]),
      )
      .filter((group) => group.length > 0);
    const sessionRows = showSessions ? orderedSessions() : [];
    const heads = !hooked && grouped.length + (sessionRows.length ? 1 : 0) > 1;
    names = grouped.flat();
    rendered = [
      ...sessionRows.map((row) => sessionKey(row.action.rowId)),
      ...names.map(profileKey),
    ];
    const notice =
      requiredTags.length === 0
        ? null
        : tokens.length > 0 && matches.size === 0 && outside > 0
          ? text.matchesOutsideTags(outside)
          : carried === 0
            ? text.noProfileWithAllTags
            : null;
    if (!rendered.length && notice === null) {
      showAbsence(
        hiddenCount > 0
          ? text.hiddenUntilSearch(hiddenCount)
          : text.noMatchingProfiles,
      );
      return;
    }
    if (selected && !rendered.includes(selected))
      select(searched ? null : relocated(selected, selectedName));
    if (!selected && query.trim()) select(rendered[0] ?? null);
    const headingAt = new Map<string, string>();
    if (heads) {
      const titleOf = (group: string[]): string => {
        const ref = active.graph.profilesByName[group[0]]?.accountRef;
        return currentAccount !== null && ref === currentAccount
          ? text.currentAccountGroup(currentAccount)
          : text.otherAccountsGroup;
      };
      for (const group of grouped) headingAt.set(group[0], titleOf(group));
    }
    const rows: ListRow[] = [];
    if (heads && sessionRows.length) {
      rows.push({ kind: "heading", title: text.runningSessionsGroup });
    }
    for (const [index, session] of sessionRows.entries()) {
      rows.push({
        kind: "session",
        key: sessionKey(session.action.rowId),
        index,
        session,
      });
    }
    for (const [index, name] of names.entries()) {
      const heading = headingAt.get(name);
      if (heading !== undefined) {
        rows.push({ kind: "heading", title: heading });
      }
      rows.push({
        kind: "profile",
        key: profileKey(name),
        index: sessionRows.length + index,
        name,
      });
    }
    if (notice !== null) rows.push({ kind: "notice", text: notice });
    const offsets = rowOffsets(
      rows.map((row) =>
        row.kind === "heading" ? LIST_HEADING_HEIGHT_PX : LIST_ROW_HEIGHT_PX,
      ),
    );
    const positions = new Map<string, number>();
    for (const [position, row] of rows.entries()) {
      if (row.kind === "session" || row.kind === "profile") {
        positions.set(row.key, position);
      }
    }
    view = { active, matches, rows, offsets, positions };
    const focus = focusedKey();
    const top = previous ? anchoredTop(previous, view) : viewport?.scrollTop;
    paint(
      view,
      includeIndex(
        windowOf(view, top),
        focus === null ? null : (positions.get(focus) ?? null),
        rows.length,
      ),
    );
    if (viewport && top !== undefined && viewport.scrollTop !== top)
      viewport.scrollTop = top;
    if (shown === null || searched) return;
    const at = Date.now();
    for (const key of rowsMoved(
      shown,
      shownTop,
      view,
      viewport?.scrollTop ?? 0,
    ))
      movedAt.set(key, at);
  };

  viewport?.addEventListener("scroll", () => {
    if (view === null) {
      return;
    }
    const range = windowOf(view);
    if (range.start === painted?.start && range.end === painted?.end) {
      return;
    }
    paint(view, range);
  });

  return {
    list,
    setActive(value) {
      known = value;
      state = loaded(value);
      arrived = true;
      render();
    },
    setUnreadable(code) {
      state = failedRead(code);
      render();
    },
    setQuery(value) {
      query = value;
    },
    setOrder(value) {
      order = value;
    },
    setTagRules(rules) {
      tagRules = rules.map((rule) => ({ tag: rule.tag, listed: rule.listed }));
    },
    setTagFilter(tags) {
      tagFilter = tags;
    },
    setDeadEnd(accountId, active) {
      deadEnd = active ? { accountId } : null;
    },
    setCurrentAccount(account) {
      currentAccount = account && /^[0-9]{12}$/.test(account) ? account : null;
    },
    setUsage(value) {
      usage = value;
    },
    setVisibleProfiles(value) {
      visible = value;
    },
    setHere(identitySlotKey) {
      here = identitySlotKey;
      render();
    },
    setSessions(value) {
      if (value === null) return;
      sessions = value;
      arrived = true;
      running = new Set(
        value.flatMap((session) => {
          const name = session.profileName ?? session.entryProfileName;
          return session.status === "active" && name ? [name] : [];
        }),
      );
    },
    moveSelection(delta) {
      if (rendered.length === 0) return null;
      const at = selected ? rendered.indexOf(selected) : -1;
      const next =
        at === -1
          ? delta > 0
            ? 0
            : rendered.length - 1
          : Math.min(Math.max(at + delta, 0), rendered.length - 1);
      select(rendered[next]);
      if (viewport && view) {
        const position = view.positions.get(rendered[next]);
        if (typeof position === "number") {
          viewport.scrollTop = scrollTopToReveal(
            view.offsets,
            position,
            viewport.scrollTop,
            viewport.clientHeight,
          );
        }
      }
      render();
      return `profile-row-${next}`;
    },
    selectedRowId() {
      const at = selected === null ? -1 : rendered.indexOf(selected);
      return at === -1 ? null : `profile-row-${at}`;
    },
    activateSelected() {
      const name = selected === null ? null : profileOfKey(selected);
      if (selected === null || !rendered.includes(selected) || name === null)
        return false;
      deps.onSwitch(name);
      return true;
    },
    hookInput() {
      if (!known || known.graph.entryProfileNames.length === 0) {
        return null;
      }
      const active = known;
      const entryProfileNames = active.graph.entryProfileNames;
      const profiles = orderProfileNames(entryProfileNames, order, {
        profilesByName: active.graph.profilesByName,
        usage,
      })
        .map((name) => active.graph.profilesByName[name])
        .filter((profile): profile is NonNullable<typeof profile> => !!profile)
        .map(listedProfileOf);
      const activeSessions = sessions
        .filter((row) => row.status === "active")
        .map((row) => ({
          profileName: row.profileName ?? row.entryProfileName,
          accountId: row.accountId,
          expiresAt: row.expiresAt,
        }));
      const currentSession = sessions.find((row) => row.rowId === here);
      return {
        profiles,
        context: {
          current:
            currentAccount === null && here === null
              ? null
              : {
                  accountId: currentAccount,
                  profileName:
                    currentSession?.profileName ??
                    currentSession?.entryProfileName ??
                    null,
                },
          sessions: activeSessions,
          enterable: entryProfileNames.filter((name) =>
            enterableNow(active.graph, name, running),
          ),
          tags: tagRules
            .map((rule) => rule.tag)
            .filter((tag) => tagFilter.includes(tag)),
          order,
          tagRules: tagRules.map((rule) => ({
            tag: rule.tag,
            listed: rule.listed,
          })),
        },
      };
    },
    render,
  };
};
