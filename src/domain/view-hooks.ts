import type {
  ListedProfile,
  ListedSession,
  SelectControl,
  ToggleControl,
} from "../../examples/script";
import type { ResolvedRoleProfile } from "./configuration";
import type { ScriptFailureCode } from "./script";
import { hasExactKeys, keysOf } from "./exact-keys";
import { MAX_SCRIPT_NAME_LENGTH, MAX_SCRIPT_PROFILES } from "./script";
import { validateProfileOrder, type ProfileOrder } from "./profile-order";
import { TAG_LISTINGS, type TagListing } from "./ui-settings";

export const VIEW_HOOK_TIMEOUT_MS = 500;
export const MAX_VIEW_CONTROLS = 6;
export const MIN_VIEW_CONTROL_OPTIONS = 2;
export const MAX_VIEW_CONTROL_OPTIONS = 12;
export const MAX_VIEW_CONTROL_LABEL_LENGTH = 40;
export const MAX_VIEW_CONTROL_VALUE_LENGTH = 64;
export const VIEW_CONTROL_ID_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/;

export type DeclaredToggleControl = Omit<ToggleControl, "default"> & {
  default: boolean;
};
export type DeclaredSelectControl = Omit<SelectControl, "default"> & {
  default: string;
};
export type DeclaredControl = DeclaredToggleControl | DeclaredSelectControl;
export type ControlStates = Record<string, boolean | string>;
export interface PopupViewContextWire {
  controls: ControlStates;
  current: { accountId: string | null; profileName: string | null } | null;
  sessions: ListedSession[];
  enterable: string[];
  tags: string[];
  order: ProfileOrder;
  tagRules: { tag: string; listed: TagListing }[];
}
export interface ViewHookInput {
  profiles: ListedProfile[];
  context: Omit<PopupViewContextWire, "controls">;
}
export interface VisibleProfilesRequestPayload {
  functionSource: string;
  profiles: ListedProfile[];
  context: PopupViewContextWire;
}
export interface ControlsRequestPayload {
  functionSource: string;
  context: PopupViewContextWire;
}
export type ViewHookResult =
  | {
      ok: true;
      kind: "view-hooks";
      controls: boolean;
      visibleProfiles: boolean;
    }
  | { ok: true; kind: "controls"; controls: DeclaredControl[] }
  | { ok: true; kind: "visible-profiles"; names: string[] }
  | { ok: false; code: ScriptFailureCode; detail: string | null };
export interface ViewHookExecutor {
  describeViewHooks(functionSource: string): Promise<ViewHookResult>;
  controls(input: ControlsRequestPayload): Promise<ViewHookResult>;
  visibleProfiles(
    input: VisibleProfilesRequestPayload,
  ): Promise<ViewHookResult>;
}

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const LISTED_PROFILE_KEYS = keysOf<ListedProfile>({
  name: "required",
  label: "required",
  accountRef: "required",
  accountName: "required",
  roleName: "required",
  tags: "required",
  source: "required",
  priority: "required",
  region: "required",
});
const CONTEXT_KEYS = keysOf<PopupViewContextWire>({
  controls: "required",
  current: "required",
  sessions: "required",
  enterable: "required",
  tags: "required",
  order: "required",
  tagRules: "required",
});
const TAG_RULE_KEYS = keysOf<PopupViewContextWire["tagRules"][number]>({
  tag: "required",
  listed: "required",
});
const CURRENT_KEYS = keysOf<NonNullable<PopupViewContextWire["current"]>>({
  accountId: "required",
  profileName: "required",
});
const SESSION_KEYS = keysOf<ListedSession>({
  profileName: "required",
  accountId: "required",
  expiresAt: "required",
});

export const profileLabelOf = (profile: {
  profileName: string;
  displayName?: string | null;
}): string => profile.displayName?.trim() || profile.profileName;

export const listedProfileOf = (
  profile: ResolvedRoleProfile,
): ListedProfile => ({
  name: profile.profileName,
  label: profileLabelOf(profile),
  accountRef: profile.accountRef,
  accountName: profile.accountName,
  roleName: profile.roleName,
  tags: [...profile.tags],
  source: profile.arwSource,
  priority: profile.arwPriority,
  region: profile.region,
});

const labelOf = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const label = value.trim();
  return [...label].length >= 1 &&
    [...label].length <= MAX_VIEW_CONTROL_LABEL_LENGTH
    ? label
    : null;
};

export const normalizeControls = (
  value: unknown,
):
  | { ok: true; controls: DeclaredControl[] }
  | { ok: false; detail: string } => {
  if (!Array.isArray(value)) {
    return {
      ok: false,
      detail: "controls has to return an array of controls.",
    };
  }
  if (value.length > MAX_VIEW_CONTROLS) {
    return { ok: false, detail: "controls returns more than 6 controls." };
  }

  const controls: DeclaredControl[] = [];
  const ids = new Set<string>();
  for (let i = 0; i < value.length; i += 1) {
    const control = value[i];
    if (!plain(control)) {
      return { ok: false, detail: `controls[${i}] must be an object.` };
    }
    const kind = control.kind;
    if (kind !== "toggle" && kind !== "select") {
      return {
        ok: false,
        detail: `controls[${i}].kind must be "toggle" or "select".`,
      };
    }
    const id = control.id;
    if (typeof id !== "string" || !VIEW_CONTROL_ID_PATTERN.test(id)) {
      return {
        ok: false,
        detail: `controls[${i}].id must start with a letter and use at most 32 letters, digits, _ or -.`,
      };
    }
    if (ids.has(id)) {
      return {
        ok: false,
        detail: `controls[${i}].id repeats an earlier id.`,
      };
    }
    ids.add(id);
    const label = labelOf(control.label);
    if (label === null) {
      return {
        ok: false,
        detail: `controls[${i}].label must be 1 to 40 characters after trimming.`,
      };
    }

    if (kind === "toggle") {
      const defaultValue = control.default;
      if (defaultValue !== undefined && typeof defaultValue !== "boolean") {
        return {
          ok: false,
          detail: `controls[${i}].default must be a boolean.`,
        };
      }
      controls.push({
        kind: "toggle",
        id,
        label,
        default: defaultValue ?? false,
      });
      continue;
    }

    const rawOptions = control.options;
    if (
      !Array.isArray(rawOptions) ||
      rawOptions.length < MIN_VIEW_CONTROL_OPTIONS ||
      rawOptions.length > MAX_VIEW_CONTROL_OPTIONS
    ) {
      return {
        ok: false,
        detail: `controls[${i}].options must list 2 to 12 options.`,
      };
    }
    const options: SelectControl["options"] = [];
    const values = new Set<string>();
    for (let j = 0; j < rawOptions.length; j += 1) {
      const option = rawOptions[j];
      if (!plain(option)) {
        return {
          ok: false,
          detail: `controls[${i}].options[${j}] must be an object.`,
        };
      }
      const optionValue = option.value;
      if (
        typeof optionValue !== "string" ||
        [...optionValue].length < 1 ||
        [...optionValue].length > MAX_VIEW_CONTROL_VALUE_LENGTH
      ) {
        return {
          ok: false,
          detail: `controls[${i}].options[${j}].value must be 1 to 64 characters.`,
        };
      }
      if (values.has(optionValue)) {
        return {
          ok: false,
          detail: `controls[${i}].options[${j}].value repeats an earlier value.`,
        };
      }
      values.add(optionValue);
      const optionLabel = labelOf(option.label);
      if (optionLabel === null) {
        return {
          ok: false,
          detail: `controls[${i}].options[${j}].label must be 1 to 40 characters after trimming.`,
        };
      }
      options.push({ value: optionValue, label: optionLabel });
    }
    const defaultValue = control.default;
    if (
      defaultValue !== undefined &&
      (typeof defaultValue !== "string" || !values.has(defaultValue))
    ) {
      return {
        ok: false,
        detail: `controls[${i}].default must be one of the option values.`,
      };
    }
    controls.push({
      kind: "select",
      id,
      label,
      options,
      default: defaultValue ?? options[0].value,
    });
  }
  return { ok: true, controls };
};

export const resolveControlStates = (
  controls: readonly DeclaredControl[],
  stored: unknown,
): ControlStates => {
  const states: ControlStates = {};
  const storedObject = plain(stored) ? stored : null;
  for (const control of controls) {
    const storedValue =
      storedObject !== null && Object.hasOwn(storedObject, control.id)
        ? storedObject[control.id]
        : undefined;
    let state: boolean | string;
    if (control.kind === "toggle") {
      state = typeof storedValue === "boolean" ? storedValue : control.default;
    } else {
      const valid =
        typeof storedValue === "string" &&
        control.options.some((option) => option.value === storedValue);
      state = valid ? storedValue : control.default;
    }
    Object.defineProperty(states, control.id, {
      configurable: true,
      enumerable: true,
      value: state,
      writable: true,
    });
  }
  return states;
};

export const rememberedControlStates = (stored: unknown): ControlStates => {
  const states: ControlStates = {};
  try {
    if (!plain(stored)) return states;
    for (const [key, value] of Object.entries(stored)) {
      if (!VIEW_CONTROL_ID_PATTERN.test(key)) continue;
      if (
        typeof value !== "boolean" &&
        (typeof value !== "string" ||
          [...value].length < 1 ||
          [...value].length > MAX_VIEW_CONTROL_VALUE_LENGTH)
      ) {
        continue;
      }
      Object.defineProperty(states, key, {
        configurable: true,
        enumerable: true,
        value,
        writable: true,
      });
    }
  } catch {
    return states;
  }
  return states;
};

export const isListedName = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length >= 1 &&
  value.length <= MAX_SCRIPT_NAME_LENGTH;

export const isListedProfiles = (value: unknown): value is ListedProfile[] => {
  if (!Array.isArray(value) || value.length > MAX_SCRIPT_PROFILES) {
    return false;
  }
  return value.every(
    (profile) =>
      plain(profile) &&
      hasExactKeys(profile, LISTED_PROFILE_KEYS) &&
      typeof profile.name === "string" &&
      typeof profile.label === "string" &&
      typeof profile.accountRef === "string" &&
      (typeof profile.accountName === "string" ||
        profile.accountName === null) &&
      typeof profile.roleName === "string" &&
      Array.isArray(profile.tags) &&
      profile.tags.every((tag) => typeof tag === "string") &&
      (typeof profile.source === "string" || profile.source === null) &&
      (typeof profile.priority === "number" || profile.priority === null) &&
      (profile.priority === null || Number.isFinite(profile.priority)) &&
      (typeof profile.region === "string" || profile.region === null),
  );
};

export const isPopupViewContextWire = (
  value: unknown,
): value is PopupViewContextWire => {
  if (!plain(value) || !hasExactKeys(value, CONTEXT_KEYS)) return false;
  if (
    !plain(value.controls) ||
    !Object.values(value.controls).every(
      (state) => typeof state === "boolean" || typeof state === "string",
    )
  ) {
    return false;
  }
  const current = value.current;
  if (
    current !== null &&
    (!plain(current) ||
      !hasExactKeys(current, CURRENT_KEYS) ||
      (typeof current.accountId !== "string" && current.accountId !== null) ||
      (typeof current.profileName !== "string" && current.profileName !== null))
  ) {
    return false;
  }
  if (
    !Array.isArray(value.sessions) ||
    !value.sessions.every(
      (session) =>
        plain(session) &&
        hasExactKeys(session, SESSION_KEYS) &&
        (typeof session.profileName === "string" ||
          session.profileName === null) &&
        (typeof session.accountId === "string" || session.accountId === null) &&
        (typeof session.expiresAt === "number" || session.expiresAt === null) &&
        (session.expiresAt === null || Number.isFinite(session.expiresAt)),
    )
  ) {
    return false;
  }
  return (
    Array.isArray(value.enterable) &&
    value.enterable.every((name) => typeof name === "string") &&
    Array.isArray(value.tags) &&
    value.tags.every((tag) => typeof tag === "string") &&
    validateProfileOrder(value.order) &&
    Array.isArray(value.tagRules) &&
    value.tagRules.every(
      (rule) =>
        plain(rule) &&
        hasExactKeys(rule, TAG_RULE_KEYS) &&
        typeof rule.tag === "string" &&
        (TAG_LISTINGS as readonly unknown[]).includes(rule.listed),
    )
  );
};

export const namesOfVisibleReturn = (value: unknown): string[] | null => {
  if (!Array.isArray(value) || value.length > MAX_SCRIPT_PROFILES) {
    return null;
  }
  const names: string[] = [];
  for (const entry of value) {
    if (isListedName(entry)) {
      names.push(entry);
    } else if (plain(entry) && isListedName(entry.name)) {
      names.push(entry.name);
    } else {
      return null;
    }
  }
  return names;
};

export const visibleNamesAmong = (
  names: readonly string[],
  known: readonly string[],
): string[] => {
  const allowed = new Set(known);
  const seen = new Set<string>();
  const visible: string[] = [];
  for (const name of names) {
    if (allowed.has(name) && !seen.has(name)) {
      seen.add(name);
      visible.push(name);
    }
  }
  return visible;
};
