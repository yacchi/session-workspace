import {
  identitySlotKeyOfLabel,
  type IdentitySlotKey,
} from "../../domain/session";
import type { Locale } from "../../domain/locale";
import type { PendingTransitionFailureCode } from "../../domain/transition";
import { isSupportedSwitchRoleUrl } from "../../domain/aws-url";
import type { SwitchRoleLookupField } from "../../domain/switch-role-form";

export interface SwitchRoleElement {
  id?: string;
  value?: string;
  checked?: boolean;
  textContent: string | null;
  getAttribute(name: string): string | null;
  querySelector(selector: string): SwitchRoleElement | null;
  querySelectorAll(selector: string): ArrayLike<SwitchRoleElement>;
  closest?(selector: string): SwitchRoleElement | null;
  click?(): void;
  disabled?: boolean;
  dispatchEvent?(event: Event): boolean;
}

export interface SwitchRoleDocument {
  location: Location;
  querySelector(selector: string): SwitchRoleElement | null;
  querySelectorAll(selector: string): ArrayLike<SwitchRoleElement>;
}

export interface SwitchRolePreparation {
  transitionId: string;
  sourceIdentitySlotKey: IdentitySlotKey | null;
  accountRef: string;
  roleName: string;
  displayName: string | null;
  color: string | null;
  sourceAccountRef?: string | null;
  sourceRoleName?: string | null;
  locale?: Locale;
}

export type SwitchRoleFallbackCode = Extract<
  PendingTransitionFailureCode,
  | "SWITCH_ROLE_FORM_UNSUPPORTED"
  | "SWITCH_ROLE_SOURCE_MISMATCH"
  | "SWITCH_ROLE_SOURCE_AMBIGUOUS"
  | "TARGET_FIELDS_MISMATCH"
>;

export type SwitchRolePreparationResult =
  | {
      kind: "prepared";
      sourceIdentitySlotKey: IdentitySlotKey | null;
      displayFilled: boolean;
      colorFilled: boolean;
    }
  | {
      kind: "manual_fallback";
      code: SwitchRoleFallbackCode;
      field?: SwitchRoleLookupField;
    };

export { isSupportedSwitchRoleUrl };

const fallback = (
  code: SwitchRoleFallbackCode,
  field?: SwitchRoleLookupField,
): Extract<SwitchRolePreparationResult, { kind: "manual_fallback" }> =>
  field === undefined
    ? { kind: "manual_fallback", code }
    : { kind: "manual_fallback", code, field };

const FIELD_SELECTORS: Record<
  "account" | "roleName" | "displayName",
  readonly string[]
> = {
  account: [
    "input[name='account']",
    "#account",
    "input[id='account']",
    "input[name='accountId']",
    "input[name='accountNumber']",
  ],
  roleName: [
    "input[name='roleName']",
    "#roleName",
    "input[id='roleName']",
    "input[name='rolename']",
    "input[name='role']",
  ],
  displayName: [
    "input[name='displayName']",
    "#displayName",
    "input[id='displayName']",
    "input[name='displayname']",
  ],
};

const FIELD_TOKENS: Record<
  "account" | "roleName" | "displayName",
  readonly string[]
> = {
  account: ["account"],
  roleName: ["rolename", "role"],
  displayName: ["displayname", "display"],
};

const NON_TEXT_INPUT_TYPES = new Set([
  "radio",
  "checkbox",
  "hidden",
  "submit",
  "button",
  "image",
  "reset",
  "file",
]);

const normalizeIdentity = (value: string | null): string =>
  (value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

const sanitizeField = (value: string): string =>
  [...value]
    .map((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127 ? " " : character;
    })
    .join("")
    .trim();

const slotFromCard = (card: SwitchRoleElement): IdentitySlotKey | null => {
  const cardValue = card.id?.startsWith("card-")
    ? card.id.slice("card-".length)
    : null;
  const radio = card.querySelector("input[type='radio']");
  const radioValue = radio?.value ?? radio?.getAttribute("value");
  if (
    !cardValue ||
    !/^[a-z0-9-]{1,253}$/i.test(cardValue) ||
    radioValue !== cardValue
  )
    return null;

  const authorizeLink = card.querySelector("a[href*='/sessions/']");
  if (authorizeLink) {
    const href = authorizeLink.getAttribute("href");
    try {
      const segments = href
        ? new URL(href, "https://signin.aws.amazon.com").pathname.split("/")
        : [];
      const index = segments.indexOf("sessions");
      if (
        index < 0 ||
        decodeURIComponent(segments[index + 1] ?? "") !== cardValue
      )
        return null;
    } catch {
      return null;
    }
  }
  return identitySlotKeyOfLabel(cardValue);
};

const setField = (element: SwitchRoleElement, value: string): void => {
  element.value = value;
  if (typeof Event !== "undefined") {
    element.dispatchEvent?.(new Event("input", { bubbles: true }));
    element.dispatchEvent?.(new Event("change", { bubbles: true }));
  }
};

export class SwitchRoleDomAdapter {
  constructor(private readonly document: SwitchRoleDocument) {}

  supported(): boolean {
    return isSupportedSwitchRoleUrl(this.document.location.href);
  }

  private findInput(
    field: "account" | "roleName" | "displayName",
  ): SwitchRoleElement | null {
    for (const selector of FIELD_SELECTORS[field]) {
      const found = this.document.querySelector(selector);
      if (found) return found;
    }
    const inputs = this.document.querySelectorAll("input");
    const matches: SwitchRoleElement[] = [];
    for (let index = 0; index < inputs.length; index++) {
      const candidate = inputs[index];
      const type = (candidate.getAttribute("type") ?? "text").toLowerCase();
      if (NON_TEXT_INPUT_TYPES.has(type)) continue;
      const identities = [
        candidate.getAttribute("name"),
        candidate.id ?? candidate.getAttribute("id"),
        candidate.getAttribute("aria-label"),
        candidate.getAttribute("placeholder"),
        candidate.getAttribute("data-testid"),
      ].map(normalizeIdentity);
      const excluded =
        field === "roleName" &&
        identities.some((identity) => identity.includes("display"));
      if (
        !excluded &&
        identities.some((identity) =>
          FIELD_TOKENS[field].some(
            (token) => identity.length > 0 && identity.startsWith(token),
          ),
        )
      )
        matches.push(candidate);
    }
    return matches.length === 1 ? matches[0] : null;
  }

  formElement(): SwitchRoleElement | null {
    const account = this.findInput("account");
    const role = this.findInput("roleName");
    const accountForm = account?.closest?.("form") ?? null;
    const roleForm = role?.closest?.("form") ?? null;
    return accountForm && accountForm === roleForm ? accountForm : null;
  }

  isSubmissionTarget(target: EventTarget | null): boolean {
    if (!target) return false;
    const form = this.formElement();
    return Boolean(form && target === (form as unknown as EventTarget));
  }

  prepare(input: SwitchRolePreparation): SwitchRolePreparationResult {
    if (!this.supported()) return fallback("SWITCH_ROLE_FORM_UNSUPPORTED");

    let selectedRadio: SwitchRoleElement | null = null;
    if (input.sourceIdentitySlotKey !== null) {
      const selector = this.document.querySelector("#session-selector");
      if (!selector)
        return fallback("SWITCH_ROLE_FORM_UNSUPPORTED", "sessionSelector");

      const matchingCards: Array<{
        card: SwitchRoleElement;
        radio: SwitchRoleElement;
      }> = [];
      const cards = selector.querySelectorAll("[id^='card-']");
      for (let index = 0; index < cards.length; index++) {
        const card = cards[index];
        const radio = card.querySelector("input[type='radio']");
        if (radio && slotFromCard(card) === input.sourceIdentitySlotKey)
          matchingCards.push({ card, radio });
      }
      if (matchingCards.length === 0)
        return fallback("SWITCH_ROLE_SOURCE_MISMATCH", "sessionCard");
      if (matchingCards.length > 1)
        return fallback("SWITCH_ROLE_SOURCE_AMBIGUOUS", "sessionCard");
      if (input.sourceAccountRef || input.sourceRoleName) {
        if (
          !input.sourceAccountRef ||
          !/^\d{12}$/.test(input.sourceAccountRef) ||
          !input.sourceRoleName
        )
          return fallback("SWITCH_ROLE_SOURCE_MISMATCH", "sessionCard");
        const cardText = sanitizeField(matchingCards[0].card.textContent ?? "");
        const hyphenatedAccount = input.sourceAccountRef.replace(
          /^(\d{4})(\d{4})(\d{4})$/,
          "$1-$2-$3",
        );
        const sourceRole = sanitizeField(input.sourceRoleName).split("/").pop();
        if (
          (!cardText.includes(input.sourceAccountRef) &&
            !cardText.includes(hyphenatedAccount)) ||
          !sourceRole ||
          !cardText.includes(sourceRole)
        )
          return fallback("SWITCH_ROLE_SOURCE_MISMATCH", "sessionCard");
      }
      selectedRadio = matchingCards[0].radio;
    } else if (input.sourceAccountRef || input.sourceRoleName)
      return fallback("SWITCH_ROLE_SOURCE_MISMATCH", "sessionCard");

    const account = this.findInput("account");
    if (!account) return fallback("SWITCH_ROLE_FORM_UNSUPPORTED", "account");
    const role = this.findInput("roleName");
    if (!role) return fallback("SWITCH_ROLE_FORM_UNSUPPORTED", "roleName");
    const accountValue = sanitizeField(account.value ?? "");
    const roleValue = sanitizeField(role.value ?? "");
    if (accountValue.length > 0 && accountValue !== input.accountRef)
      return fallback("TARGET_FIELDS_MISMATCH", "account");
    if (roleValue.length > 0 && roleValue !== input.roleName)
      return fallback("TARGET_FIELDS_MISMATCH", "roleName");

    let display: SwitchRoleElement | null = null;
    if (input.displayName !== null) {
      display = this.findInput("displayName");
      if (!display)
        return fallback("SWITCH_ROLE_FORM_UNSUPPORTED", "displayName");
    }

    let color: SwitchRoleElement | null = null;
    if (input.color !== null) {
      const colors = this.document.querySelectorAll("input[name='color']");
      for (let index = 0; colors && index < colors.length; index++) {
        const candidate = colors[index];
        if (
          (
            candidate.value ?? candidate.getAttribute("value")
          )?.toLowerCase() === input.color.toLowerCase()
        ) {
          color = candidate;
          break;
        }
      }
      if (!color) return fallback("SWITCH_ROLE_FORM_UNSUPPORTED", "color");
    }

    if (selectedRadio && selectedRadio.checked !== true)
      selectedRadio.click?.();
    if (accountValue !== input.accountRef) setField(account, input.accountRef);
    if (roleValue !== input.roleName) setField(role, input.roleName);
    if (display && input.displayName !== null)
      setField(display, input.displayName);
    if (color?.checked !== true) color?.click?.();

    return {
      kind: "prepared",
      sourceIdentitySlotKey: input.sourceIdentitySlotKey,
      displayFilled: display !== null,
      colorFilled: color !== null,
    };
  }

  verifySubmission(input: SwitchRolePreparation): SwitchRolePreparationResult {
    if (!this.supported()) return fallback("SWITCH_ROLE_FORM_UNSUPPORTED");
    if (input.sourceIdentitySlotKey !== null) {
      const selector = this.document.querySelector("#session-selector");
      if (!selector)
        return fallback("SWITCH_ROLE_FORM_UNSUPPORTED", "sessionSelector");
      const selected: IdentitySlotKey[] = [];
      const cards = selector.querySelectorAll("[id^='card-']");
      for (let index = 0; index < cards.length; index++) {
        const card = cards[index];
        const radio = card.querySelector("input[type='radio']");
        const slot = slotFromCard(card);
        if (radio?.checked === true && slot) selected.push(slot);
      }
      if (selected.length > 1)
        return fallback("SWITCH_ROLE_SOURCE_AMBIGUOUS", "sessionCard");
      if (selected.length !== 1 || selected[0] !== input.sourceIdentitySlotKey)
        return fallback("SWITCH_ROLE_SOURCE_MISMATCH", "sessionCard");
      if (input.sourceAccountRef || input.sourceRoleName) {
        const selectedCard = [...Array(cards.length).keys()]
          .map((index) => cards[index])
          .find((candidate) => {
            const radio = candidate.querySelector("input[type='radio']");
            return radio?.checked === true;
          });
        const sourceRole = sanitizeField(input.sourceRoleName ?? "")
          .split("/")
          .pop();
        const cardText = sanitizeField(selectedCard?.textContent ?? "");
        const hyphenatedAccount = (input.sourceAccountRef ?? "").replace(
          /^(\d{4})(\d{4})(\d{4})$/,
          "$1-$2-$3",
        );
        if (
          !input.sourceAccountRef ||
          !/^\d{12}$/.test(input.sourceAccountRef) ||
          !sourceRole ||
          (!cardText.includes(input.sourceAccountRef) &&
            !cardText.includes(hyphenatedAccount)) ||
          !cardText.includes(sourceRole)
        )
          return fallback("SWITCH_ROLE_SOURCE_MISMATCH", "sessionCard");
      }
    } else if (input.sourceAccountRef || input.sourceRoleName)
      return fallback("SWITCH_ROLE_SOURCE_MISMATCH", "sessionCard");

    const account = this.findInput("account");
    const role = this.findInput("roleName");
    const display =
      input.displayName === null ? null : this.findInput("displayName");
    if (!account) return fallback("TARGET_FIELDS_MISMATCH", "account");
    if (!role) return fallback("TARGET_FIELDS_MISMATCH", "roleName");
    if (sanitizeField(account.value ?? "") !== input.accountRef)
      return fallback("TARGET_FIELDS_MISMATCH", "account");
    if (sanitizeField(role.value ?? "") !== input.roleName)
      return fallback("TARGET_FIELDS_MISMATCH", "roleName");
    if (
      input.displayName !== null &&
      (!display || sanitizeField(display.value ?? "") !== input.displayName)
    )
      return fallback("TARGET_FIELDS_MISMATCH", "displayName");

    let colorFilled = false;
    if (input.color !== null) {
      const colors = this.document.querySelectorAll("input[name='color']");
      for (let index = 0; index < colors.length; index++) {
        const candidate = colors[index];
        if (
          candidate.checked === true &&
          (
            candidate.value ?? candidate.getAttribute("value")
          )?.toLowerCase() === input.color.toLowerCase()
        ) {
          colorFilled = true;
          break;
        }
      }
      if (!colorFilled) return fallback("TARGET_FIELDS_MISMATCH", "color");
    }
    return {
      kind: "prepared",
      sourceIdentitySlotKey: input.sourceIdentitySlotKey,
      displayFilled: input.displayName !== null,
      colorFilled,
    };
  }

  submitExactRecovery(
    input: SwitchRolePreparation,
    formFreshAfter: number,
    now = Date.now(),
  ):
    | {
        kind: "submitted";
        sourceIdentitySlotKey: IdentitySlotKey | null;
        submittedAt: number;
      }
    | {
        kind: "manual_fallback";
        code: SwitchRoleFallbackCode | "FORM_STALE";
        field?: SwitchRoleLookupField;
      } {
    if (
      !Number.isSafeInteger(formFreshAfter) ||
      formFreshAfter < 0 ||
      now < formFreshAfter ||
      now - formFreshAfter > 1_000
    )
      return { kind: "manual_fallback", code: "FORM_STALE" };
    const verified = this.verifySubmission(input);
    if (verified.kind !== "prepared") return verified;
    const form = this.formElement();
    if (!form) return fallback("SWITCH_ROLE_FORM_UNSUPPORTED", "form");
    const candidates = form.querySelectorAll(
      "button[type='submit'],input[type='submit']",
    );
    const exact: SwitchRoleElement[] = [];
    for (let index = 0; index < candidates.length; index++) {
      const candidate = candidates[index];
      const labels = [
        candidate.getAttribute("aria-label"),
        candidate.getAttribute("value"),
        candidate.value,
        candidate.textContent,
      ]
        .filter(Boolean)
        .map((label) => String(label).replace(/\s+/g, " ").trim());
      if (
        labels.some((label) =>
          /^(?:switch role|ロールの切り替え|ロールを切り替える)$/i.test(label),
        ) &&
        candidate.disabled !== true &&
        candidate.getAttribute("disabled") === null &&
        candidate.getAttribute("aria-disabled") !== "true"
      )
        exact.push(candidate);
    }
    if (exact.length !== 1 || !exact[0].click)
      return fallback("SWITCH_ROLE_FORM_UNSUPPORTED", "form");
    exact[0].click();
    return {
      kind: "submitted",
      sourceIdentitySlotKey: input.sourceIdentitySlotKey,
      submittedAt: now,
    };
  }
}
