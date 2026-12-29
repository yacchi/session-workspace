import {
  MAX_PROVIDER_ENTRIES,
  SELECTABLE_PROVIDER_SOURCE_KINDS,
  defaultProviderIntegrationSettings,
  providerEntryTags,
  providerEntryTargets,
  type ProviderEntry,
  type ProviderEntryKind,
  type ProviderIntegrationSettings,
  type SelectableProviderSourceKind,
} from "../domain/provider-integration";
import {
  formatRolePatterns,
  type FetchIdentityResolution,
  MAX_ROLE_PATTERNS,
  resolvedPatternIdentity,
  validateRolePattern,
} from "../domain/fetch-identity-pattern";
import { parseExactLoopbackEndpoint } from "../domain/loopback-configuration";
import type { AssignedAccount } from "./assigned-roles";
import {
  markAdministered,
  markFromOrganization,
  organizationCopy,
} from "./organization-copy";
import {
  NO_ORGANIZATION_MARKS,
  type OrganizationMarks,
} from "../domain/organization-record";
import {
  DEFAULT_UI_SETTINGS,
  type ProviderCacheMaxAge,
} from "../domain/ui-settings";
import { createProviderCacheAgeField } from "./provider-cache-age-field";
import { createGuideLink, type GuideTarget } from "./guide-link";
import { createOptionsHelp, type OptionsHelp } from "./options-help";
import {
  defaultIdentityCenterMethod,
  identityCenterMethodOf,
  parsePortalStartUrl,
  withIdentityCenterMethod,
  type AwsCredentialDeployment,
  type IdentityCenterMethod,
  type ProviderFetchIdentity,
  type SignedInUser,
  validateIdentityCenterAccountId,
} from "../domain/identity-center-authorization";
import {
  identityCenterConnectionsOfIni,
  sessionProblems,
  sessionSourceKinds,
  sessionUsable,
  type DerivedIdentityCenterConnection,
} from "../domain/identity-center-from-config";
import {
  addableConnections,
  applySessionDeclarations,
  derivedProviderName,
  iniLinkNotices,
  linkSameNamedProviders,
  pendingIniProviders,
  type IniLinkNotice,
} from "../domain/derived-identity-center-providers";
import {
  removeProviderSession,
  sessionWriteBackable,
  type ProviderSessionRemoval,
} from "../domain/provider-session-write-back";
import { planProviderSave } from "../domain/provider-save-write-back";
import {
  writeAwsProjectsBack,
  type SettingsWriteBack,
} from "../domain/settings-ini-write-back";
import {
  portalDeploymentOf,
  portalSessionIni,
  portalSessionName,
  offeredPortals,
  type PortalOffer,
} from "../domain/portal-tab-session";
import type { DismissedPortalStore } from "../infrastructure/dismissed-portal-repository";
import {
  connectPendingProvider,
  type ConnectAttempt,
} from "./pending-provider-connect";
import {
  connectPermissionOrigins,
  ensureConnectPermissions,
} from "./provider-connect-permissions";
import {
  ChromeOptionalHostPermissionGateway,
  type OptionalHostPermissionGateway,
} from "./s3-host-permission";
import type { ParsedIni } from "../domain/ini";
import type { Locale } from "../domain/locale";
import type { ProviderAuthState } from "../domain/configuration-provider";
import type { ProviderAuthSummary } from "../shared/provider-integration-messages";
import type { ProviderRefreshSummary } from "../shared/provider-integration-messages";
import {
  PROJECT_PORTAL_URL,
  PROJECT_PROVIDER_ID,
  PROJECT_SIGN_IN_URL,
} from "../domain/project-entry";
import {
  buildProviderEntry,
  checkS3BucketRegion,
  describeProviderLastFetch,
  patternResolutionLine,
  describeSignedIn,
  identityCenterDeploymentFromValues,
  grantS3Location,
  providerCopy,
  type S3LocationGrant,
  providerEntryDisplayName,
  providerKindLabel,
  projectProviderRowState,
  providerRowState,
  providerRowStateLabel,
  providerRowStateMark,
  type ProviderRowState,
  failureText,
  providerSourceKindLabel,
  providerSourcesLabel,
  remainingSpan,
  portalSessionRemaining,
  sessionDeadlineInSight,
  type ProviderCopy,
} from "./provider-ui";
import {
  exactS3PermissionOrigin,
  formatS3Uri,
  isCommercialAwsRegion,
  KNOWN_COMMERCIAL_AWS_REGIONS,
  parseS3Location,
  readS3Locations,
  s3ObjectKeyAt,
  s3ObjectKeyList,
  s3ObjectKeyOf,
  type S3ObjectKey,
} from "../domain/s3-configuration";
import {
  resolveS3KeyTemplate,
  s3KeyVariablesOf,
  invalidS3KeyVariable,
} from "../domain/s3-key-template";
import { describeIniSessionProblems } from "./ini-session-problems";
import {
  ChromeHostPermissionLedger,
  returnHostPermissions,
  type HostPermissionLedger,
} from "./host-permission-ledger";
import {
  describeAbsence,
  failedRead,
  loaded,
  readValue,
  unread,
  type ReadState,
} from "../domain/read-state";

export interface ProviderRefreshOutcome {
  ok: boolean;
  text: string;
}

export interface ProviderListSectionOptions {
  locale: Locale;
  detectOpenPortals?: boolean;
  onDetectOpenPortalsChange?: (detect: boolean) => void;
  providerCacheMaxAge?: ProviderCacheMaxAge;
  onProviderCacheMaxAgeChange?: (value: ProviderCacheMaxAge) => void;
  onSave: (
    providers: ProviderEntry[],
  ) => Promise<ProviderIntegrationSettings | null>;
  onSelect?: (providerId: string) => void;
  onConnect?: (providerId: string) => void;
  onDisconnect?: (providerId: string) => void;
  onRefreshProvider?: (providerId: string) => Promise<ProviderRefreshOutcome>;
  onRetryLoad?: () => void;
  onRefreshSettled?: () => Promise<void> | void;
  hostPermissions?: HostPermissionLedger;
  permissions?: OptionalHostPermissionGateway;
  onConnectGranted?: (providerId: string) => Promise<ConnectAttempt>;
  onManualWriteBack?: (text: string) => Promise<boolean>;
  onListAssignedRoles?: (
    providerId: string,
    accountId: string,
  ) => Promise<string[] | null>;
  onListAssignedAccounts?: (
    providerId: string,
  ) => Promise<AssignedAccount[] | null>;
  onListTabUrls?: () => Promise<readonly string[]>;
  portalDismissals?: DismissedPortalStore;
}

export interface ProviderListSection {
  readonly element: HTMLElement;
  readonly settingsElement: HTMLElement;
  setLocale(locale: Locale): void;
  setDetectOpenPortals(detect: boolean): void;
  setProviderCacheMaxAge(value: ProviderCacheMaxAge): void;
  setAdministered(marks: OrganizationMarks): void;
  setManualConfiguration(
    parsed: ParsedIni | null,
    appliedText?: string | null,
  ): void;
  setSettings(settings: ProviderIntegrationSettings | null): void;
  setUnreadable(code: string | null): void;
  setAuths(auths: readonly ProviderAuthSummary[]): void;
  setRefreshes(refreshes: readonly ProviderRefreshSummary[]): void;
  setBusy(busy: boolean): void;
  setStatus(text: string, alert?: boolean): void;
  refreshPortalTabs(): Promise<void>;
  openRequestedPortal(startUrl: string): Promise<void>;
}

interface S3RowValue {
  pattern: string;
  url: string;
}

interface EditorField {
  wrapper: HTMLDivElement;
  caption: HTMLSpanElement;
  help: OptionsHelp | null;
  note: HTMLParagraphElement | null;
  error: HTMLParagraphElement;
}

type DetailsMode = "view" | "edit";

const guideTargetOfKind = (kind: string): GuideTarget =>
  kind === "loopback"
    ? "providers#native-local-service"
    : kind === "project"
      ? "providers#aws-projects-builder-id"
      : "providers#identity-center";

export const createProviderListSection = (
  options: ProviderListSectionOptions,
): ProviderListSection => {
  let locale = options.locale;
  const copy = (): ProviderCopy => providerCopy(locale);
  const hostPermissions =
    options.hostPermissions ?? new ChromeHostPermissionLedger();
  const permissions =
    options.permissions ?? new ChromeOptionalHostPermissionGateway();
  let state: ReadState<ProviderIntegrationSettings> = unread();
  let auths: readonly ProviderAuthSummary[] = [];
  let refreshes: readonly ProviderRefreshSummary[] = [];
  let editing: string | null = null;
  let mode: DetailsMode = "view";
  let editorBaseline = "";
  let returnFocusTo: HTMLElement | null = null;
  let busy = false;
  let marks: OrganizationMarks = NO_ORGANIZATION_MARKS;
  let manualConfiguration: ParsedIni | null = null;
  let appliedText: string | null = null;
  const iniConnectionOf = (
    entry: ProviderEntry | null,
  ): DerivedIdentityCenterConnection | null =>
    entry?.kind === "s3" &&
    entry.derivedFrom !== null &&
    manualConfiguration !== null
      ? (identityCenterConnectionsOfIni(manualConfiguration).find(
          (connection) => connection.sessionName === entry.derivedFrom,
        ) ?? null)
      : null;
  const writeBackOf = (
    entry: ProviderEntry | null,
  ): { raw: string; from: string } | null =>
    options.onManualWriteBack !== undefined &&
    appliedText !== null &&
    entry?.kind === "s3" &&
    entry.derivedFrom !== null &&
    sessionWriteBackable(appliedText, entry.derivedFrom)
      ? { raw: appliedText, from: entry.derivedFrom }
      : null;
  let iniS3Locked = false;
  let iniSourcesLocked = false;
  const lockedRowButtons = new Set<HTMLButtonElement>();
  let statusProviderId: string | null = null;
  const rowStatus = new Map<string, { text: string; alert: boolean }>();
  let listStatusText = "";
  let listStatusAlert = false;
  let refreshing = false;
  let runningProviderId: string | null = null;
  let discarding = false;
  let pendingRemoval: {
    providerId: string;
    returnFocusTo: HTMLElement | null;
  } | null = null;

  const section = document.createElement("section");
  section.id = "provider-list";
  section.className = "options-section";
  section.setAttribute("aria-labelledby", "provider-list-title");
  const title = document.createElement("h2");
  title.id = "provider-list-title";
  const titleHelp = createOptionsHelp("options-help-providers", []);
  const listGuide = createGuideLink(locale, "providers");
  const titleRow = document.createElement("div");
  titleRow.className = "options-row";
  titleRow.append(title, titleHelp.element, listGuide.element);
  const intro = document.createElement("p");
  intro.className = "options-intro";
  section.append(titleRow, intro);

  const portalTabs = document.createElement("div");
  portalTabs.id = "provider-portal-tabs";
  portalTabs.hidden = true;
  section.append(portalTabs);

  const listActions = document.createElement("div");
  listActions.className = "options-actions provider-list-actions";
  const refreshAllButton = document.createElement("button");
  refreshAllButton.id = "provider-refresh-all";
  refreshAllButton.type = "button";
  const addProvider = document.createElement("button");
  addProvider.id = "provider-add";
  addProvider.type = "button";
  listActions.append(refreshAllButton, addProvider);
  section.append(listActions);

  const list = document.createElement("ul");
  list.id = "provider-list-entries";
  list.className = "provider-cards";
  list.setAttribute("role", "list");
  section.append(list);

  const empty = document.createElement("p");
  empty.id = "provider-list-empty";
  empty.className = "field-help";
  section.append(empty);
  const retryLoad = document.createElement("button");
  retryLoad.id = "provider-list-retry";
  retryLoad.type = "button";
  retryLoad.hidden = true;
  retryLoad.addEventListener("click", () => {
    options.onRetryLoad?.();
  });
  section.append(retryLoad);

  const status = document.createElement("p");
  status.id = "provider-list-status";
  status.className = "provider-list-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  status.hidden = true;
  const statusScope = document.createElement("span");
  statusScope.className = "provider-list-status-scope";
  const statusText = document.createElement("span");
  statusText.className = "provider-list-status-text";
  status.append(statusScope, statusText);
  section.append(status);

  const settingsSection = document.createElement("section");
  settingsSection.id = "provider-settings";
  settingsSection.className = "options-section";
  settingsSection.setAttribute("aria-labelledby", "provider-settings-title");
  const settingsTitle = document.createElement("h2");
  settingsTitle.id = "provider-settings-title";
  const settingsTitleRow = document.createElement("div");
  settingsTitleRow.className = "options-row";
  settingsTitleRow.append(settingsTitle);
  settingsSection.append(settingsTitleRow);

  const detectField = document.createElement("div");
  detectField.className = "options-field options-check";
  const detectLabel = document.createElement("label");
  detectLabel.htmlFor = "options-detect-open-portals";
  const detectToggle = document.createElement("input");
  detectToggle.id = detectLabel.htmlFor;
  detectToggle.type = "checkbox";
  const detectCaption = document.createElement("span");
  const detectHelp = document.createElement("p");
  detectHelp.id = "options-detect-open-portals-help";
  detectHelp.className = "field-help";
  detectToggle.setAttribute("aria-describedby", detectHelp.id);
  detectLabel.append(detectToggle, detectCaption);
  detectField.append(detectLabel, detectHelp);
  settingsSection.append(detectField);

  const cacheAge = createProviderCacheAgeField({
    value:
      options.providerCacheMaxAge ??
      DEFAULT_UI_SETTINGS.providerCacheMaxAgeMinutes,
    onChange: (value) => options.onProviderCacheMaxAgeChange?.(value),
  });
  settingsSection.append(cacheAge.element);

  const dialog = document.createElement("dialog");
  dialog.id = "provider-details-dialog";
  dialog.className = "provider-details-dialog";
  dialog.setAttribute("aria-labelledby", "provider-details-title");
  dialog.setAttribute("tabindex", "-1");
  const dialogTitle = document.createElement("h3");
  dialogTitle.id = "provider-details-title";
  const dialogHeader = document.createElement("div");
  dialogHeader.className = "provider-details-header";
  const closeDetails = document.createElement("button");
  closeDetails.id = "provider-details-close";
  closeDetails.type = "button";
  closeDetails.className = "provider-details-close";
  const closeMark = document.createElement("span");
  closeMark.className = "provider-details-close-mark";
  closeMark.setAttribute("aria-hidden", "true");
  closeMark.textContent = "×";
  const closeLabel = document.createElement("span");
  closeDetails.append(closeMark, closeLabel);
  const dialogGuide = createGuideLink(locale, "providers#identity-center");
  dialogHeader.append(dialogTitle, dialogGuide.element, closeDetails);
  dialog.append(dialogHeader);

  const view = document.createElement("div");
  view.id = "provider-details-view";
  view.className = "provider-details-view";
  dialog.append(view);

  const summary = document.createElement("dl");
  summary.id = "provider-details-summary";
  summary.className = "provider-details-summary";
  view.append(summary);

  const enabledField = document.createElement("div");
  enabledField.className = "options-field options-check provider-details-check";
  const enabledLabel = document.createElement("label");
  enabledLabel.htmlFor = "provider-details-enabled";
  const enabledCaption = document.createElement("span");
  const enabledToggle = document.createElement("input");
  enabledToggle.id = "provider-details-enabled";
  enabledToggle.type = "checkbox";
  const enabledHelp = document.createElement("p");
  enabledHelp.id = "provider-details-enabled-help";
  enabledHelp.className = "field-help";
  enabledToggle.setAttribute("aria-describedby", enabledHelp.id);
  enabledLabel.append(enabledToggle, enabledCaption);
  enabledField.append(enabledLabel, enabledHelp);
  view.append(enabledField);

  const viewActions = document.createElement("div");
  viewActions.className = "options-actions";
  const editEntry = document.createElement("button");
  editEntry.id = "provider-details-edit";
  editEntry.type = "button";
  viewActions.append(editEntry);
  view.append(viewActions);
  const externalLink = (
    url: string,
    label: string = url,
  ): HTMLAnchorElement | null => {
    try {
      if (new URL(url).protocol !== "https:") return null;
    } catch {
      return null;
    }
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = label;
    return link;
  };
  const linkOrText = (url: string): Node[] | string => {
    const link = externalLink(url);
    return link ? [link] : url;
  };
  const signInLink = (): HTMLAnchorElement => {
    const link = externalLink(PROJECT_SIGN_IN_URL, copy().rowSignIn);
    if (!link) throw new Error("Invalid project sign-in URL");
    link.className = "provider-row-sign-in";
    return link;
  };
  const summaryRow = (
    term: string | readonly Node[],
    value: string | readonly Node[],
    className = "",
  ): void => {
    const name = document.createElement("dt");
    name.className = "provider-details-term";
    if (typeof term === "string") name.textContent = term;
    else name.append(...term);
    const detail = document.createElement("dd");
    detail.className =
      className.length > 0
        ? `provider-details-value ${className}`
        : "provider-details-value";
    if (typeof value === "string") detail.textContent = value;
    else detail.append(...value);
    summary.append(name, detail);
  };

  const editor = document.createElement("form");
  editor.id = "provider-editor";
  editor.className = "provider-editor";
  editor.setAttribute("aria-labelledby", "provider-editor-title");
  const editorTitle = document.createElement("h4");
  editorTitle.id = "provider-editor-title";
  editor.append(editorTitle);

  const fields = new Map<HTMLElement, EditorField>();
  const field = (
    id: string,
    control: HTMLInputElement | HTMLSelectElement,
    extra: { help?: boolean; note?: boolean } = {},
  ): HTMLDivElement => {
    control.id = id;
    const wrapper = document.createElement("div");
    wrapper.className = "options-field";
    const label = document.createElement("label");
    label.htmlFor = id;
    const caption = document.createElement("span");
    const help =
      extra.help === true ? createOptionsHelp(`options-help-${id}`, []) : null;
    if (help === null) label.append(caption, control);
    else {
      caption.id = `${id}-caption`;
      control.setAttribute("aria-labelledby", caption.id);
      const head = document.createElement("span");
      head.className = "options-row";
      head.append(caption, help.element);
      label.append(head, control);
    }
    let note: HTMLParagraphElement | null = null;
    if (extra.note === true) {
      note = document.createElement("p");
      note.id = `${id}-help`;
      note.className = "field-help";
    }
    const error = document.createElement("p");
    error.id = `${id}-error`;
    error.className = "field-error";
    error.setAttribute("role", "alert");
    control.setAttribute(
      "aria-describedby",
      [
        note?.id,
        help === null ? undefined : `options-help-${id}-text`,
        error.id,
      ]
        .filter((part) => part !== undefined)
        .join(" "),
    );
    wrapper.append(label, ...(note === null ? [] : [note]), error);
    fields.set(control, { wrapper, caption, help, note, error });
    return wrapper;
  };
  let regionRefusal: string | null = null;
  const shownControl = (control: HTMLElement): HTMLElement =>
    control === s3Region && s3RegionField.hidden ? s3RegionChoice : control;
  const showFieldError = (shown: HTMLElement, message: string | null): void => {
    const control = shownControl(shown);
    const entry = fields.get(control);
    if (!entry) return;
    entry.error.textContent = message ?? "";
    if (message) control.setAttribute("aria-invalid", "true");
    else control.removeAttribute("aria-invalid");
  };
  const clearFieldErrors = (): void => {
    for (const control of fields.keys()) showFieldError(control, null);
    sourcesError.textContent = "";
    regionRefusal = null;
  };
  const fieldLabelOf = (control: HTMLElement): string =>
    fields.get(control)?.caption.textContent ?? "";
  const reportFieldError = (shown: HTMLElement, reason?: string): void => {
    const control = shownControl(shown);
    const message = reason ?? copy().fieldInvalid(fieldLabelOf(control));
    showFieldError(control, message);
    setStatus(message, true);
    control.focus();
  };

  const nameInput = document.createElement("input");
  nameInput.maxLength = 64;
  const kindSelect = document.createElement("select");
  const kinds: ProviderEntryKind[] = ["s3", "loopback", "project"];
  for (const kind of kinds) kindSelect.append(new Option(kind, kind));
  const projectKindOption = kindSelect.options[kinds.indexOf("project")];
  const nameField = field("provider-editor-name", nameInput, { help: true });
  const nameNote = document.createElement("p");
  nameNote.id = "provider-editor-name-note";
  nameNote.className = "field-help";
  nameNote.hidden = true;
  nameField.append(nameNote);
  editor.append(
    nameField,
    field("provider-editor-kind", kindSelect, { note: true }),
  );

  const sourcesField = document.createElement("fieldset");
  sourcesField.id = "provider-editor-sources";
  sourcesField.className = "options-field provider-editor-sources";
  const sourcesLegend = document.createElement("legend");
  const sourcesCaption = document.createElement("span");
  sourcesCaption.id = "provider-editor-sources-caption";
  const sourcesHelp = createOptionsHelp("options-help-provider-sources", []);
  sourcesLegend.className = "options-row";
  sourcesLegend.append(sourcesCaption, sourcesHelp.element);
  sourcesField.setAttribute("aria-labelledby", sourcesCaption.id);
  sourcesField.setAttribute(
    "aria-describedby",
    "options-help-provider-sources-text",
  );
  const sourcesError = document.createElement("p");
  sourcesError.id = "provider-editor-sources-error";
  sourcesError.className = "field-error";
  sourcesError.setAttribute("role", "alert");
  const iniS3Note = document.createElement("p");
  iniS3Note.id = "provider-editor-ini-s3";
  iniS3Note.className = "field-help";
  iniS3Note.hidden = true;
  sourcesField.append(sourcesLegend, iniS3Note);

  const s3Uri = document.createElement("input");
  const s3UriField = field("provider-editor-s3-uri", s3Uri, { help: true });
  const s3Region = document.createElement("input");
  const s3RegionField = field("provider-editor-s3-region", s3Region);
  const s3RegionChoice = document.createElement("select");
  const s3RegionChoiceField = field(
    "provider-editor-s3-region-choice",
    s3RegionChoice,
    { help: true },
  );
  let s3RegionManual = false;
  const OTHER_REGION = "other";
  let s3RegionDefault = "";
  const showS3RegionChoice = (): void => {
    const typed = s3Region.value.trim();
    const manual =
      s3RegionManual ||
      (typed !== "" && !KNOWN_COMMERCIAL_AWS_REGIONS.includes(typed));
    const text = copy();
    s3RegionChoice.replaceChildren(
      new Option(text.s3RegionDefaultChoice(s3RegionDefault || "—"), ""),
      ...KNOWN_COMMERCIAL_AWS_REGIONS.map(
        (region) => new Option(region, region),
      ),
      new Option(text.s3RegionOther, OTHER_REGION),
    );
    s3RegionChoice.value = manual ? OTHER_REGION : typed;
    s3RegionField.hidden = !manual;
  };
  const showS3RegionDefault = (next: string): void => {
    if (s3Region.value.trim() === next) s3Region.value = "";
    s3RegionDefault = next;
    s3Region.placeholder = next;
    s3RegionManual = false;
    showS3RegionChoice();
  };
  s3RegionChoice.addEventListener("change", () => {
    clearRegionRefusal();
    if (s3RegionChoice.value === OTHER_REGION) {
      s3RegionManual = true;
      showS3RegionChoice();
      s3Region.focus();
      return;
    }
    s3RegionManual = false;
    s3Region.value = s3RegionChoice.value;
    showS3RegionChoice();
  });
  const s3Settings = document.createElement("div");
  s3Settings.className = "options-field provider-source-settings";
  const s3PerRoleField = document.createElement("div");
  s3PerRoleField.className = "options-check";
  const s3PerRoleLabel = document.createElement("label");
  const s3PerRole = document.createElement("input");
  s3PerRole.id = "provider-editor-s3-per-role";
  s3PerRole.type = "checkbox";
  s3PerRoleLabel.htmlFor = s3PerRole.id;
  const s3PerRoleCaption = document.createElement("span");
  s3PerRoleLabel.append(s3PerRole, s3PerRoleCaption);
  s3PerRoleField.append(s3PerRoleLabel);
  s3Settings.append(
    s3PerRoleField,
    s3UriField,
    s3RegionChoiceField,
    s3RegionField,
  );
  const s3Rows = Array.from({ length: MAX_ROLE_PATTERNS }, (_, index) => {
    const id = `provider-editor-s3-row-${index + 1}`;
    const element = document.createElement("div");
    element.className = "provider-editor-s3-row";
    element.id = id;
    const pattern = document.createElement("input");
    pattern.maxLength = 64;
    const url = document.createElement("input");
    const remove = document.createElement("button");
    remove.id = `${id}-remove`;
    remove.type = "button";
    element.append(
      field(`${id}-role`, pattern),
      field(`${id}-uri`, url),
      remove,
    );
    return { element, pattern, url, remove };
  });
  const s3RowList = document.createElement("div");
  s3RowList.id = "provider-editor-s3-rows";
  const s3RowNote = document.createElement("p");
  s3RowNote.className = "field-help";
  const s3RowAdd = document.createElement("button");
  s3RowAdd.id = "provider-editor-s3-row-add";
  s3RowAdd.type = "button";
  s3RowList.append(s3RowNote, ...s3Rows.map((row) => row.element), s3RowAdd);
  let s3RowValues: S3RowValue[] = [];
  let s3RowsLeftAs = "";
  let s3RowFocused: number | null = null;
  const clearRegionRefusal = (): void => {
    if (regionRefusal === null) return;
    const refusal = regionRefusal;
    regionRefusal = null;
    if (fields.get(shownControl(s3Region))?.error.textContent === refusal)
      showFieldError(s3Region, null);
    if (listStatusText === refusal) {
      listStatusText = "";
      listStatusAlert = false;
    }
    for (const [providerId, owned] of rowStatus)
      if (owned.text === refusal) rowStatus.delete(providerId);
    renderStatus();
  };
  const adoptUrlRegion = (url: string): void => {
    clearRegionRefusal();
    const region = parseS3Location(url.trim())?.region ?? null;
    if (region !== null) {
      s3Region.value = region;
      showS3RegionChoice();
    }
  };
  s3Uri.addEventListener("input", () => adoptUrlRegion(s3Uri.value));
  s3Region.addEventListener("input", clearRegionRefusal);
  const sourceSettings: Partial<
    Record<SelectableProviderSourceKind, HTMLDivElement>
  > = { s3: s3Settings };

  const sourceToggles = new Map<
    SelectableProviderSourceKind,
    {
      input: HTMLInputElement;
      caption: HTMLSpanElement;
      group: HTMLDivElement;
    }
  >();
  for (const sourceKind of SELECTABLE_PROVIDER_SOURCE_KINDS) {
    const group = document.createElement("div");
    group.id = `provider-editor-source-group-${sourceKind}`;
    group.className = "provider-source-group";
    const wrapper = document.createElement("div");
    wrapper.className = "options-check provider-editor-source";
    const label = document.createElement("label");
    label.htmlFor = `provider-editor-source-${sourceKind}`;
    const input = document.createElement("input");
    input.id = label.htmlFor;
    input.type = "checkbox";
    input.value = sourceKind;
    const caption = document.createElement("span");
    label.append(input, caption);
    wrapper.append(label);
    group.append(wrapper);
    const settings = sourceSettings[sourceKind];
    if (settings) group.append(settings);
    sourcesField.append(group);
    sourceToggles.set(sourceKind, { input, caption, group });
  }
  sourcesField.append(sourcesError);

  const s3Fields = document.createElement("div");
  s3Fields.id = "provider-editor-s3";
  const identityCenterTitle = document.createElement("h4");
  const noSessionNote = document.createElement("p");
  noSessionNote.id = "provider-editor-no-session";
  noSessionNote.className = "field-help";
  noSessionNote.hidden = true;
  const icSession = document.createElement("select");
  const icSessionField = field("provider-editor-ic-session", icSession, {
    note: true,
  });
  const icSessionSummary = document.createElement("p");
  icSessionSummary.id = "provider-editor-ic-summary";
  icSessionSummary.className = "field-help";
  const icMethod = document.createElement("select");
  const icMethodPortal = new Option("portal-session", "portal-session");
  const icMethodOidc = new Option("oidc", "oidc");
  icMethod.append(icMethodPortal, icMethodOidc);
  const icMethodField = field("provider-editor-ic-method", icMethod, {
    help: true,
  });
  const icMethodNote = document.createElement("p");
  icMethodNote.id = "provider-editor-ic-method-note";
  icMethodNote.className = "field-help";
  icMethodNote.hidden = true;
  const icFetchAccount = document.createElement("input");
  icFetchAccount.maxLength = 12;
  icFetchAccount.inputMode = "numeric";
  const icFetchRole = document.createElement("input");
  icFetchRole.maxLength = 600;
  const icFetchAccountChoice = document.createElement("select");
  const icFetchAccountChoiceField = field(
    "provider-editor-ic-fetch-account-choice",
    icFetchAccountChoice,
  );
  icFetchAccountChoiceField.hidden = true;
  const icFetchAccountField = field(
    "provider-editor-ic-fetch-account",
    icFetchAccount,
    { note: true },
  );
  const icFetchRoleChoice = document.createElement("select");
  const icFetchRoleChoiceField = field(
    "provider-editor-ic-fetch-role-choice",
    icFetchRoleChoice,
  );
  icFetchRoleChoiceField.hidden = true;
  s3Fields.append(
    identityCenterTitle,
    noSessionNote,
    icSessionField,
    icSessionSummary,
    icMethodField,
    icMethodNote,
  );
  editor.append(s3Fields, sourcesField);
  const listAfterConnect = document.createElement("p");
  listAfterConnect.id = "provider-editor-list-after-connect";
  listAfterConnect.className = "field-help";
  listAfterConnect.hidden = true;
  const icFetchRoleField = field("provider-editor-ic-fetch-role", icFetchRole, {
    help: true,
    note: true,
  });
  s3Settings.append(
    icFetchAccountChoiceField,
    icFetchAccountField,
    icFetchRoleChoiceField,
    icFetchRoleField,
    s3RowList,
    listAfterConnect,
  );
  const showS3Rows = (): void => {
    const perRole = s3PerRole.checked;
    s3UriField.hidden = perRole;
    icFetchRoleField.hidden = perRole;
    s3RowList.hidden = !perRole;
    for (const [index, row] of s3Rows.entries()) {
      const value = s3RowValues[index];
      row.element.hidden = value === undefined;
      row.pattern.value = value?.pattern ?? "";
      row.url.value = value?.url ?? "";
      row.remove.hidden = s3RowValues.length <= 1;
    }
    s3RowAdd.hidden = s3RowValues.length >= MAX_ROLE_PATTERNS;
  };
  const clearS3RowErrors = (): void => {
    for (const row of s3Rows) {
      showFieldError(row.pattern, null);
      showFieldError(row.url, null);
    }
  };
  const sharedS3Fields = (): string =>
    JSON.stringify([icFetchRole.value, s3Uri.value]);
  const fillS3Fields = (
    source: { bucket: string; key: S3ObjectKey } | null,
    patterns: readonly string[],
  ): void => {
    const urls =
      source === null
        ? []
        : s3ObjectKeyList(source.key).map((key) =>
            formatS3Uri({ bucket: source.bucket, key }),
          );
    icFetchRole.value = formatRolePatterns(patterns);
    s3Uri.value = urls[0] ?? "";
    s3PerRole.checked = urls.length > 1;
    s3RowValues =
      urls.length > 1
        ? urls.map((url, index) => ({ pattern: patterns[index] ?? "", url }))
        : [];
    s3RowsLeftAs = "";
    s3RowFocused = null;
    showS3Rows();
  };
  s3PerRole.addEventListener("change", () => {
    clearRegionRefusal();
    if (!s3PerRole.checked) {
      icFetchRole.value = s3RowValues
        .map((row) => row.pattern.trim())
        .filter((pattern) => pattern !== "")
        .join(", ");
      s3Uri.value = s3RowValues[0]?.url ?? "";
      s3RowsLeftAs = sharedS3Fields();
    } else if (s3RowsLeftAs !== sharedS3Fields()) {
      s3RowValues = icFetchRole.value
        .split(",")
        .slice(0, MAX_ROLE_PATTERNS)
        .map((pattern) => ({ pattern: pattern.trim(), url: s3Uri.value }));
    }
    s3RowFocused = null;
    clearS3RowErrors();
    showS3Rows();
  });
  for (const [index, row] of s3Rows.entries()) {
    const store = (): void => {
      s3RowValues[index] = { pattern: row.pattern.value, url: row.url.value };
    };
    row.pattern.addEventListener("input", store);
    row.pattern.addEventListener("focus", () => {
      s3RowFocused = index;
    });
    row.url.addEventListener("input", () => {
      store();
      adoptUrlRegion(row.url.value);
    });
    row.url.addEventListener("focus", () => {
      s3RowFocused = index;
    });
    row.remove.addEventListener("click", () => {
      s3RowValues.splice(index, 1);
      s3RowFocused = null;
      clearRegionRefusal();
      clearS3RowErrors();
      showS3Rows();
      s3Rows[Math.min(index, s3RowValues.length - 1)].pattern.focus();
    });
  }
  s3RowAdd.addEventListener("click", () => {
    s3RowValues.push({ pattern: "", url: "" });
    showS3Rows();
    s3RowFocused = s3RowValues.length - 1;
    s3Rows[s3RowFocused].pattern.focus();
  });
  const fillS3RowPattern = (role: string): void => {
    const blank = s3RowValues.findIndex((row) => row.pattern.trim() === "");
    const index = s3RowFocused ?? (blank >= 0 ? blank : s3RowValues.length);
    if (index >= MAX_ROLE_PATTERNS) return;
    s3RowValues[index] = { url: s3RowValues[index]?.url ?? "", pattern: role };
    showS3Rows();
  };

  const loopbackFields = document.createElement("div");
  loopbackFields.id = "provider-editor-loopback";
  const loopbackUrl = document.createElement("input");
  loopbackUrl.type = "url";
  loopbackFields.append(field("provider-editor-endpoint", loopbackUrl));
  editor.append(loopbackFields);

  const editorActions = document.createElement("div");
  editorActions.className = "options-actions";
  const saveEntry = document.createElement("button");
  saveEntry.id = "provider-editor-save";
  saveEntry.type = "button";
  const cancelEntry = document.createElement("button");
  cancelEntry.id = "provider-editor-cancel";
  cancelEntry.type = "button";
  editorActions.append(saveEntry, cancelEntry);
  editor.append(editorActions);
  dialog.append(editor);

  const danger = document.createElement("div");
  danger.id = "provider-details-danger";
  danger.className = "options-actions provider-details-danger";
  const disconnectEntry = document.createElement("button");
  disconnectEntry.id = "provider-details-disconnect";
  disconnectEntry.type = "button";
  const removeEntryButton = document.createElement("button");
  removeEntryButton.id = "provider-details-remove";
  removeEntryButton.type = "button";
  removeEntryButton.className = "provider-danger";
  danger.append(disconnectEntry, removeEntryButton);
  view.append(danger);
  section.append(dialog);

  const discardDialog = document.createElement("dialog");
  discardDialog.id = "provider-discard-dialog";
  discardDialog.className = "provider-remove-dialog";
  discardDialog.setAttribute("aria-labelledby", "provider-discard-title");
  discardDialog.setAttribute("aria-describedby", "provider-discard-message");
  const discardTitle = document.createElement("h3");
  discardTitle.id = "provider-discard-title";
  const discardMessage = document.createElement("p");
  discardMessage.id = "provider-discard-message";
  discardMessage.className = "provider-remove-message";
  const discardActions = document.createElement("div");
  discardActions.className = "options-actions";
  const keepEditing = document.createElement("button");
  keepEditing.id = "provider-discard-keep";
  keepEditing.type = "button";
  const confirmDiscard = document.createElement("button");
  confirmDiscard.id = "provider-discard-confirm";
  confirmDiscard.type = "button";
  confirmDiscard.className = "provider-danger";
  discardActions.append(keepEditing, confirmDiscard);
  discardDialog.append(discardTitle, discardMessage, discardActions);
  section.append(discardDialog);

  const removeDialog = document.createElement("dialog");
  removeDialog.id = "provider-remove-dialog";
  removeDialog.className = "provider-remove-dialog";
  removeDialog.setAttribute("aria-labelledby", "provider-remove-title");
  removeDialog.setAttribute("aria-describedby", "provider-remove-message");
  const removeTitle = document.createElement("h3");
  removeTitle.id = "provider-remove-title";
  const removeMessage = document.createElement("p");
  removeMessage.id = "provider-remove-message";
  removeMessage.className = "provider-remove-message";
  const removeActions = document.createElement("div");
  removeActions.className = "options-actions";
  const cancelRemove = document.createElement("button");
  cancelRemove.id = "provider-remove-cancel";
  cancelRemove.type = "button";
  const confirmRemove = document.createElement("button");
  confirmRemove.id = "provider-remove-confirm";
  confirmRemove.type = "button";
  confirmRemove.className = "provider-danger";
  removeActions.append(cancelRemove, confirmRemove);
  removeDialog.append(removeTitle, removeMessage, removeActions);
  section.append(removeDialog);

  const portalDialog = document.createElement("dialog");
  portalDialog.id = "provider-portal-dialog";
  portalDialog.className = "provider-remove-dialog";
  portalDialog.setAttribute("aria-labelledby", "provider-portal-title");
  portalDialog.setAttribute("aria-describedby", "provider-portal-message");
  const portalTitle = document.createElement("h3");
  portalTitle.id = "provider-portal-title";
  const portalMessage = document.createElement("p");
  portalMessage.id = "provider-portal-message";
  portalMessage.className = "provider-remove-message";
  const portalActions = document.createElement("div");
  portalActions.className = "options-actions";
  const confirmPortal = document.createElement("button");
  confirmPortal.id = "provider-portal-confirm";
  confirmPortal.type = "button";
  const cancelPortal = document.createElement("button");
  cancelPortal.id = "provider-portal-cancel";
  cancelPortal.type = "button";
  portalActions.append(confirmPortal, cancelPortal);
  portalDialog.append(portalTitle, portalMessage, portalActions);
  section.append(portalDialog);

  const identityCenterControls: Record<string, HTMLElement> = {
    startUrl: icSession,
    oidcRegion: icSession,
    accountId: icFetchAccount,
    roleName: icFetchRole,
  };

  const settingsValue = (): ProviderIntegrationSettings | null =>
    readValue(state);
  const entries = (): ProviderEntry[] => settingsValue()?.providers ?? [];
  const entryOf = (providerId: string): ProviderEntry | null =>
    entries().find((entry) => entry.id === providerId) ?? null;
  const authStateOf = (providerId: string): ProviderAuthState =>
    auths.find((entry) => entry.providerId === providerId)?.authState ??
    "not-connected";
  const expiresAtOf = (providerId: string): number | null =>
    auths.find((entry) => entry.providerId === providerId)?.expiresAt ?? null;
  const failureCodeOf = (providerId: string): string | null =>
    auths.find((entry) => entry.providerId === providerId)?.failureCode ?? null;
  const signedInUserOf = (providerId: string): SignedInUser | null => {
    const auth = auths.find((entry) => entry.providerId === providerId);
    return auth?.authState === "connected" && auth.method === "identity-center"
      ? (auth.signedIn ?? null)
      : null;
  };
  const fetchResolutionOf = (
    providerId: string,
  ): FetchIdentityResolution | null =>
    auths.find((entry) => entry.providerId === providerId)?.fetchIdentity ??
    null;
  const shownTargets = (entry: ProviderEntry): string[] => {
    if (entry.kind !== "s3") return providerEntryTargets(entry);
    const identity = typeof entry.key === "string" ? null : entry.fetchIdentity;
    const selected =
      identity === null
        ? null
        : resolvedPatternIdentity(
            fetchResolutionOf(entry.id),
            identity.accountId,
            identity.rolePatterns,
          );
    const key = s3ObjectKeyAt(entry.key, selected?.patternIndex ?? -1);
    if (key === null) return providerEntryTargets(entry);
    const filled = resolveS3KeyTemplate(key, signedInUserOf(entry.id));
    return providerEntryTargets({
      ...entry,
      key: filled.ok ? filled.key : key,
    });
  };
  const signedInOf = (providerId: string): string | null =>
    describeSignedIn(signedInUserOf(providerId), locale);
  const originsDenied = (providerId: string): boolean =>
    auths.find((entry) => entry.providerId === providerId)?.originsGranted ===
    false;
  const refreshOf = (providerId: string): ProviderRefreshSummary | null =>
    refreshes.find((entry) => entry.providerId === providerId) ?? null;
  const rowStateOf = (entry: ProviderEntry): ProviderRowState =>
    entry.kind === "project"
      ? projectProviderRowState(entry.enabled, refreshOf(entry.id))
      : providerRowState(
          entry.enabled,
          authStateOf(entry.id),
          auths.find((item) => item.providerId === entry.id)?.originsGranted,
        );

  const rowStatuses = new Map<string, HTMLParagraphElement>();
  const rowMarks = new Map<
    string,
    { row: HTMLLIElement; running: HTMLElement }
  >();

  const renderRunning = (): void => {
    for (const [providerId, node] of rowMarks) {
      const running = providerId === runningProviderId;
      node.running.hidden = !running;
      node.row.classList.toggle("provider-row-running", running);
      if (running) node.row.setAttribute("aria-busy", "true");
      else node.row.removeAttribute("aria-busy");
    }
  };
  const renderStatus = (): void => {
    for (const [providerId, line] of rowStatuses) {
      const owned = rowStatus.get(providerId) ?? null;
      const owns = owned !== null && owned.text.length > 0;
      line.textContent = owns ? owned.text : "";
      line.hidden = !owns;
      line.classList.toggle("failed", owns && owned.alert);
      line.setAttribute("role", owns && owned.alert ? "alert" : "status");
    }
    statusText.textContent = listStatusText;
    status.hidden = listStatusText.length === 0;
    status.setAttribute("role", listStatusAlert ? "alert" : "status");
    renderRunning();
  };
  const setStatus = (text: string, alert = false): void => {
    rowStatus.clear();
    const targeted =
      statusProviderId !== null && rowStatuses.has(statusProviderId);
    if (targeted && statusProviderId !== null && text.length > 0)
      rowStatus.set(statusProviderId, { text, alert });
    listStatusText = targeted ? "" : text;
    listStatusAlert = alert;
    renderStatus();
  };

  const renderSummary = (): void => {
    const text = copy();
    const entry =
      editing !== null && editing.length > 0 ? entryOf(editing) : null;
    summary.replaceChildren();
    summary.hidden = entry === null;
    if (entry !== null) dialogGuide.setTarget(guideTargetOfKind(entry.kind));
    danger.hidden = entry === null;
    disconnectEntry.hidden = entry?.kind === "project";
    enabledField.hidden = entry === null;
    viewActions.hidden = entry === null || entry.kind === "project";
    editEntry.hidden = entry?.kind === "project";
    if (!entry) {
      applyEntryLocks();
      return;
    }
    const shown = providerEntryDisplayName(text, entry);
    enabledToggle.checked = entry.enabled;
    summaryRow(text.columnName, shown);
    summaryRow(text.columnKind, providerKindLabel(text, entry.kind));
    summaryRow(text.columnSources, providerSourcesLabel(text, entry));
    if (providerEntryTags(entry).length > 0)
      summaryRow(text.providerTags, providerEntryTags(entry).join(", "));
    const target =
      entry.kind === "s3" && entry.sources.includes("identity-center")
        ? shownTargets(entry).flatMap((part, index) => {
            const value =
              index === 0
                ? (externalLink(part) ?? document.createTextNode(part))
                : document.createTextNode(part);
            return index === 0
              ? [value]
              : [document.createTextNode(" · "), value];
          })
        : shownTargets(entry).join(" · ");
    summaryRow(text.columnTarget, target, "provider-details-target");
    if (entry.kind === "project")
      summaryRow(text.portal, linkOrText(PROJECT_PORTAL_URL));
    if (entry.kind === "s3") {
      summaryRow(text.startUrl, linkOrText(entry.awsDeployment.startUrl));
      summaryRow(text.oidcRegion, entry.awsDeployment.oidcRegion);
      summaryRow(
        text.identityCenterMethod,
        identityCenterMethodOf(entry.awsDeployment) === "portal-session"
          ? text.identityCenterMethodPortal
          : text.identityCenterMethodOidc,
      );
      if (entry.fetchIdentity !== null) {
        summaryRow(text.accountId, entry.fetchIdentity.accountId);
        summaryRow(
          text.roleName,
          formatRolePatterns(entry.fetchIdentity.rolePatterns),
        );
      }
    }
    const rowState = rowStateOf(entry);
    const stateValue =
      entry.kind === "project" && rowState === "signed-out"
        ? [
            document.createTextNode(providerRowStateLabel(text, rowState)),
            document.createTextNode(" "),
            signInLink(),
          ]
        : providerRowStateLabel(text, rowState);
    summaryRow(text.columnAuth, stateValue);
    if (entry.kind === "s3") {
      const variables = s3KeyVariablesOf(signedInUserOf(entry.id)).map(
        (variable) => ({ token: variable.token, value: variable.value }),
      );
      const identity = entry.fetchIdentity;
      const shown =
        identity !== null
          ? patternResolutionLine(text, identity, fetchResolutionOf(entry.id))
          : entry.sources.includes("s3")
            ? text.fetchNotSet
            : null;
      if (shown !== null) {
        variables.push({ token: "sws_s3_role_name", value: shown });
      }
      if (variables.length > 0) {
        const list = document.createElement("ul");
        list.id = "provider-details-key-variables";
        list.className = "provider-details-key-variables";
        for (const variable of variables) {
          const item = document.createElement("li");
          const token = document.createElement("code");
          token.textContent = variable.token;
          const value = document.createElement("span");
          value.textContent = variable.value;
          item.append(token, document.createTextNode(": "), value);
          list.append(item);
        }
        const help = createOptionsHelp(
          "options-help-provider-key-variables",
          [],
        );
        help.setText(
          text.helpButtonLabel(text.keyVariables),
          text.keyVariablesHelp,
        );
        const term = document.createElement("span");
        term.className = "options-row";
        term.append(document.createTextNode(text.keyVariables), help.element);
        summaryRow([term], [list], "provider-details-key-variables-row");
      }
    }
    summaryRow(
      text.lastFetch,
      describeProviderLastFetch(text, refreshOf(entry.id), locale).text,
    );
    enabledToggle.setAttribute(
      "aria-label",
      `${text.providerEnabled}: ${shown}`,
    );
    editEntry.setAttribute("aria-label", `${text.detailsEdit}: ${shown}`);
    disconnectEntry.setAttribute("aria-label", `${text.disconnect}: ${shown}`);
    removeEntryButton.setAttribute(
      "aria-label",
      `${text.providerRemove}: ${shown}`,
    );
    applyEntryLocks();
  };

  const selectedSourceKinds = (): SelectableProviderSourceKind[] =>
    SELECTABLE_PROVIDER_SOURCE_KINDS.filter(
      (kind) => sourceToggles.get(kind)?.input.checked ?? false,
    );

  const showSourceFields = (): void => {
    for (const [kind, toggle] of sourceToggles) {
      const on = toggle.input.checked;
      toggle.group.classList.toggle("provider-source-group-on", on);
      toggle.input.disabled =
        iniSourcesLocked || (kind === "s3" && iniS3Locked);
      const settings = sourceSettings[kind];
      if (settings) settings.classList.toggle("options-field-inert", !on);
    }
    s3Uri.disabled = !(sourceToggles.get("s3")?.input.checked ?? false);
    s3Region.disabled = s3Uri.disabled;
    s3RegionChoice.disabled = s3Uri.disabled;
    icFetchAccount.disabled = iniS3Locked;
    icFetchAccountChoice.disabled = iniS3Locked;
    icFetchRole.disabled = iniS3Locked;
    icFetchRoleChoice.disabled =
      iniS3Locked || (s3PerRole.checked && s3Uri.disabled);
    if (iniS3Locked) {
      s3Uri.disabled = true;
      s3Region.disabled = true;
      s3RegionChoice.disabled = true;
    }
    s3PerRole.disabled = s3Uri.disabled;
    s3RowAdd.disabled = s3Uri.disabled;
    for (const row of s3Rows) {
      row.pattern.disabled = s3Uri.disabled;
      row.url.disabled = s3Uri.disabled;
      row.remove.disabled = s3Uri.disabled;
    }
  };

  const adding = (): boolean => editing === "";
  const addingS3 = (): boolean => adding() && kindSelect.value === "s3";
  const addingWithoutSession = (): boolean =>
    addingS3() &&
    addableConnections(
      settingsValue() ?? defaultProviderIntegrationSettings(),
      manualConfiguration,
    ).length === 0;

  const showNameAndAction = (): void => {
    const text = copy();
    const isS3 = kindSelect.value === "s3";
    nameField.hidden = kindSelect.value === "project" || addingS3();
    nameInput.readOnly = isS3;
    nameNote.textContent = isS3 ? text.providerNameFromSession : "";
    nameNote.hidden = !isS3;
    saveEntry.textContent = addingS3() ? text.saveAndConnect : text.save;
  };

  const showKindFields = (): void => {
    const isS3 = kindSelect.value === "s3";
    const noSession = addingWithoutSession();
    s3Fields.hidden = !isS3;
    noSessionNote.hidden = !noSession;
    icSessionField.hidden = !addingS3() || noSession;
    icMethodField.hidden = noSession;
    sourcesField.hidden = !isS3 || noSession;
    loopbackFields.hidden = kindSelect.value !== "loopback";
    dialogGuide.setTarget(guideTargetOfKind(kindSelect.value));
    const kindNote = fields.get(kindSelect)?.note;
    if (kindNote) kindNote.hidden = kindSelect.value !== "project";
    showNameAndAction();
    showSourceFields();
    applyEntryLocks();
  };

  const connectGranted = (providerId: string): Promise<ConnectAttempt> => {
    statusProviderId = providerId;
    options.onSelect?.(providerId);
    return (
      options.onConnectGranted?.(providerId) ??
      Promise.resolve({ ok: false, text: "", alert: false })
    );
  };

  const pendingRow = (
    connection: DerivedIdentityCenterConnection,
    text: ProviderCopy,
  ): HTMLLIElement => {
    const row = document.createElement("li");
    row.className = "provider-card";
    row.setAttribute("role", "listitem");
    row.dataset.pendingSession = connection.sessionName;
    const name = derivedProviderName(connection);

    const heading = document.createElement("h3");
    heading.className = "provider-card-name";
    heading.textContent = name;

    const stateCell = document.createElement("div");
    stateCell.className = "provider-card-state provider-state-not-connected";
    const chip = document.createElement("span");
    chip.className = "provider-state-chip";
    const mark = document.createElement("span");
    mark.className = "provider-state-mark";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = providerRowStateMark("not-connected");
    const stateLabel = document.createElement("span");
    stateLabel.className = "provider-state-label";
    stateLabel.textContent = text.pendingState;
    chip.append(mark, stateLabel);
    stateCell.append(chip);

    const connect = document.createElement("button");
    connect.type = "button";
    connect.className = "provider-row-connect";
    connect.textContent = text.connect;
    connect.setAttribute("aria-label", `${text.connect}: ${name}`);
    connect.disabled = busy;
    connect.addEventListener("click", () => {
      const current = settingsValue();
      if (current === null) return;
      statusProviderId = null;
      void connectPendingProvider(connection, {
        settings: current,
        latest: settingsValue,
        gateway: permissions,
        save: publish,
        giveBack: (origins) =>
          returnHostPermissions(origins, settingsValue(), hostPermissions),
        connect: connectGranted,
      }).then((outcome) => {
        if (outcome.kind === "denied")
          setStatus(failureText(copy(), "PERMISSION_DENIED"), true);
        else if (outcome.kind === "full")
          setStatus(copy().providerListFull(MAX_PROVIDER_ENTRIES), true);
        else if (outcome.kind === "not-connected") {
          statusProviderId = null;
          if (outcome.attempt.text !== "")
            setStatus(outcome.attempt.text, outcome.attempt.alert);
        }
      });
    });
    const primary = document.createElement("div");
    primary.className = "provider-row-primary";
    primary.append(connect);

    const from = document.createElement("p");
    from.className = "field-help";
    from.textContent = text.pendingFromManual(connection.sessionName);
    const help = document.createElement("p");
    help.className = "field-help";
    help.textContent = text.pendingHelp;

    row.append(heading, stateCell, primary, from, help);
    return row;
  };

  let tabUrls: readonly string[] = [];
  let dismissedPortals: readonly string[] = [];
  let detectOpenPortals =
    options.detectOpenPortals ?? DEFAULT_UI_SETTINGS.detectOpenPortals;
  detectToggle.checked = detectOpenPortals;
  let requestedOffer: PortalOffer | null = null;

  const portalOffersOf = (
    urls: readonly string[],
    dismissed: readonly string[],
  ): PortalOffer[] =>
    !detectOpenPortals ||
    options.onManualWriteBack === undefined ||
    settingsValue() === null
      ? []
      : offeredPortals(urls, entries(), manualConfiguration, dismissed);

  const renderPortalTabs = (): void => {
    const text = copy();
    const shown = portalOffersOf(tabUrls, dismissedPortals);
    portalTabs.replaceChildren(
      ...shown.map((offer) => {
        const { startUrl } = offer;
        const notice = document.createElement("div");
        notice.className = "provider-portal-tab";
        const message = document.createElement("p");
        message.className = "field-help";
        message.textContent = text.portalTabNotice(startUrl);
        const add = document.createElement("button");
        add.type = "button";
        add.className = "provider-portal-add";
        add.textContent = text.portalTabAdd;
        add.setAttribute("aria-label", `${text.portalTabAdd}: ${startUrl}`);
        add.disabled = busy;
        add.addEventListener("click", () => {
          addPortal(offer);
        });
        const dismiss = document.createElement("button");
        dismiss.type = "button";
        dismiss.className = "provider-portal-dismiss";
        dismiss.textContent = text.portalTabDismiss;
        dismiss.setAttribute(
          "aria-label",
          `${text.portalTabDismiss}: ${startUrl}`,
        );
        dismiss.disabled = busy;
        dismiss.addEventListener("click", () => {
          dismissPortal(startUrl);
        });
        notice.append(message, add, dismiss);
        if (!marks.settings.has("detectOpenPortals")) {
          const stop = document.createElement("button");
          stop.type = "button";
          stop.className = "provider-portal-stop";
          stop.textContent = text.portalTabStop;
          stop.disabled = busy;
          stop.addEventListener("click", () => {
            changeDetectOpenPortals(false);
            detectToggle.focus();
          });
          notice.append(stop);
        }
        return notice;
      }),
    );
    portalTabs.hidden = shown.length === 0;
  };

  const dismissPortal = (startUrl: string): void => {
    dismissedPortals = [startUrl, ...dismissedPortals];
    renderPortalTabs();
    void options.portalDismissals?.add(startUrl).catch(() => undefined);
  };

  const adoptDetectOpenPortals = (detect: boolean): void => {
    const turnedOn = detect && !detectOpenPortals;
    detectOpenPortals = detect;
    detectToggle.checked = detect;
    if (!detect) tabUrls = [];
    renderPortalTabs();
    if (turnedOn) void refreshPortalTabs();
  };

  const changeDetectOpenPortals = (detect: boolean): void => {
    adoptDetectOpenPortals(detect);
    options.onDetectOpenPortalsChange?.(detect);
  };
  detectToggle.addEventListener("change", () => {
    changeDetectOpenPortals(detectToggle.checked);
  });

  const refreshPortalTabs = async (): Promise<void> => {
    if (options.onListTabUrls === undefined || !detectOpenPortals) return;
    const [urls, dismissed] = await Promise.all([
      options.onListTabUrls().catch(() => []),
      options.portalDismissals?.read().catch(() => []) ?? [],
    ]);
    if (!detectOpenPortals) return;
    tabUrls = urls;
    dismissedPortals = dismissed;
    renderPortalTabs();
  };

  const renderList = (): void => {
    const text = copy();
    const shown = settingsValue();
    const pending =
      shown === null ? [] : pendingIniProviders(shown, manualConfiguration);
    const notices =
      shown === null
        ? new Map<string, IniLinkNotice>()
        : iniLinkNotices(shown, manualConfiguration);
    list.replaceChildren();
    rowStatuses.clear();
    lockedRowButtons.clear();
    rowMarks.clear();
    for (const entry of entries()) {
      const row = document.createElement("li");
      row.className = "provider-card";
      row.setAttribute("role", "listitem");
      row.dataset.providerId = entry.id;
      const authState = authStateOf(entry.id);
      const portal =
        entry.kind === "s3" &&
        identityCenterMethodOf(entry.awsDeployment) === "portal-session";
      const portalBroken =
        portal &&
        (failureCodeOf(entry.id) === "PORTAL_API_BROKEN" ||
          refreshOf(entry.id)?.lastFailureCode === "PORTAL_API_BROKEN");
      const rowState = rowStateOf(entry);
      const strength = providerStrength(entry.id);

      const name = document.createElement("h3");
      name.className = "provider-card-name";
      name.textContent = providerEntryDisplayName(text, entry);

      const stateCell = document.createElement("div");
      stateCell.className = `provider-card-state provider-state-${rowState}`;
      const chip = document.createElement("span");
      chip.className = "provider-state-chip";
      const mark = document.createElement("span");
      mark.className = "provider-state-mark";
      mark.setAttribute("aria-hidden", "true");
      mark.textContent = providerRowStateMark(rowState);
      const stateLabel = document.createElement("span");
      stateLabel.className = "provider-state-label";
      stateLabel.textContent = providerRowStateLabel(text, rowState);
      chip.append(mark, stateLabel);
      stateCell.append(chip);
      if (entry.kind === "project" && rowState === "signed-out")
        stateCell.append(signInLink());
      const running = document.createElement("span");
      running.className = "provider-state-running";
      const runningMark = document.createElement("span");
      runningMark.className = "provider-state-mark";
      runningMark.setAttribute("aria-hidden", "true");
      runningMark.textContent = "◐";
      const runningLabel = document.createElement("span");
      runningLabel.textContent = text.rowRunning;
      running.append(runningMark, runningLabel);
      running.hidden = true;
      stateCell.append(running);
      rowMarks.set(entry.id, { row, running });

      const rowButton = (
        className: string,
        label: string,
        run: (button: HTMLButtonElement) => void,
      ): HTMLButtonElement => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = className;
        button.textContent = label;
        button.setAttribute(
          "aria-label",
          `${label}: ${providerEntryDisplayName(text, entry)}`,
        );
        button.disabled = busy;
        button.addEventListener("click", () => run(button));
        return button;
      };
      const primary = document.createElement("div");
      primary.className = "provider-row-primary";
      const connectLabel =
        rowState === "not-connected" ? text.connect : text.reconnect;
      const firstButton = (): HTMLButtonElement | null => {
        if (entry.kind === "project" && entry.enabled) return null;
        if (!entry.enabled)
          return rowButton("provider-row-enable", text.rowEnable, () => {
            statusProviderId = entry.id;
            options.onSelect?.(entry.id);
            void enableEntry(entry.id);
          });
        const button = rowButton("provider-row-connect", connectLabel, () => {
          statusProviderId = entry.id;
          options.onSelect?.(entry.id);
          options.onConnect?.(entry.id);
        });
        button.dataset.rowState = rowState;
        return button;
      };
      const first = firstButton();
      primary.append(
        ...(first ? [first] : []),
        rowButton("provider-row-details", text.rowDetails, (button) => {
          options.onSelect?.(entry.id);
          openEditor(entry.id, button);
        }),
      );
      if (portalBroken) {
        const switchOidc = rowButton(
          "provider-row-switch-oidc",
          text.portalSwitchToOidc,
          () => {
            statusProviderId = entry.id;
            options.onSelect?.(entry.id);
            void switchToOidc(entry.id);
          },
        );
        if (strength === "fixed") {
          lockedRowButtons.add(switchOidc);
          switchOidc.disabled = true;
        }
        primary.append(switchOidc);
      }

      const facts = document.createElement("dl");
      facts.className = "provider-card-facts";
      const fact = (term: string, value: string, className = ""): void => {
        const dt = document.createElement("dt");
        dt.className = "provider-fact-term";
        dt.textContent = term;
        const dd = document.createElement("dd");
        dd.className =
          className.length > 0
            ? `provider-fact-value ${className}`
            : "provider-fact-value";
        dd.textContent = value;
        facts.append(dt, dd);
      };
      fact(text.columnKind, providerKindLabel(text, entry.kind));
      fact(text.columnSources, providerSourcesLabel(text, entry));
      fact(
        text.columnTarget,
        shownTargets(entry).join(" · "),
        "provider-target",
      );
      fact(
        text.lastFetch,
        describeProviderLastFetch(text, refreshOf(entry.id), locale).text,
      );
      if (entry.kind !== "project") {
        if (!entry.enabled)
          fact(text.columnAuth, providerRowStateLabel(text, authState));
        const signedInLabel = signedInOf(entry.id);
        if (signedInLabel !== null) fact(text.signedInAs, signedInLabel);
        const expiresAt = expiresAtOf(entry.id);
        const denied = originsDenied(entry.id);
        if (denied && authState === "connected")
          fact(text.columnAuth, text.originsRevoked);
        else if (
          denied &&
          authState === "not-connected" &&
          entry.kind === "s3" &&
          entry.enabled
        )
          fact(text.columnAuth, text.notConnectedYet);
        else if (portal) {
          if (
            authState === "connected" &&
            expiresAt !== null &&
            sessionDeadlineInSight(expiresAt)
          )
            fact(
              text.portalSessionRemaining,
              portalSessionRemaining(expiresAt, locale),
            );
        } else if (authState === "connected" && expiresAt !== null)
          fact(text.sessionRemaining, remainingSpan(expiresAt, locale));
      }
      if (portalBroken)
        fact(text.columnAuth, text.portalBroken, "provider-portal-broken");

      const line = document.createElement("p");
      line.className = "provider-row-status";
      line.setAttribute("role", "status");
      line.setAttribute("aria-live", "polite");
      line.hidden = true;
      rowStatuses.set(entry.id, line);

      const notice = notices.get(entry.id);
      let noticeEl: HTMLParagraphElement | null = null;
      if (notice !== undefined) {
        noticeEl = document.createElement("p");
        noticeEl.className = "provider-ini-notice";
        noticeEl.textContent =
          notice.kind === "other-identity-center"
            ? text.iniNoticeOtherIdentityCenter(notice.sessionName)
            : text.iniNoticeNameDiffers(notice.sessionName);
      }

      row.append(
        name,
        stateCell,
        primary,
        facts,
        ...(noticeEl ? [noticeEl] : []),
        line,
      );
      if (strength !== null)
        markFromOrganization(
          row,
          organizationCopy(locale).fromOrganization,
          name,
        );
      list.append(row);
    }
    for (const connection of pending) list.append(pendingRow(connection, text));
    renderPortalTabs();
    for (const providerId of [...rowStatus.keys()])
      if (!rowStatuses.has(providerId)) rowStatus.delete(providerId);
    renderSummary();
    renderStatus();
    const count = entries().length;
    const absence = describeAbsence(
      state,
      {
        loading: copy().loading,
        unreadable: copy().providersUnreadable,
        empty: copy().providersEmpty,
      },
      (value) => value.providers.length === 0 && pending.length === 0,
    );
    empty.textContent = absence?.text ?? "";
    empty.hidden = absence === null;
    retryLoad.hidden = !absence?.retryable;
    retryLoad.textContent = copy().retryStatus;
    list.hidden = count + pending.length === 0;
    addProvider.disabled = busy || count >= MAX_PROVIDER_ENTRIES;
    refreshAllButton.disabled = busy || count === 0;
  };

  const editingEntry = (): ProviderEntry | null =>
    editing !== null && editing.length > 0 ? entryOf(editing) : null;

  const providerStrength = (providerId: string) =>
    marks.providers.get(providerId) ?? null;

  const applyDetectOpenPortalsMark = (): void => {
    markAdministered(
      detectLabel,
      [detectToggle],
      marks.settings.has("detectOpenPortals")
        ? organizationCopy(locale).administered
        : null,
    );
    cacheAge.setAdministered(
      marks.settings.has("providerCacheMaxAgeMinutes")
        ? organizationCopy(locale).administered
        : null,
    );
  };

  const applyEntryLocks = (): void => {
    const entry = editingEntry();
    const strength = entry ? providerStrength(entry.id) : null;
    const locked = strength === "fixed";
    markFromOrganization(
      summary,
      strength !== null ? organizationCopy(locale).fromOrganization : null,
    );
    editEntry.disabled = busy || locked;
    enabledToggle.disabled = busy || locked;
    removeEntryButton.disabled = busy || locked;
    saveEntry.disabled = busy || locked || addingWithoutSession();
  };

  const chosenSessionConnection = (): DerivedIdentityCenterConnection | null =>
    addableConnections(
      settingsValue() ?? { schemaVersion: 2, providers: [] },
      manualConfiguration,
    ).find((connection) => connection.sessionName === icSession.value) ?? null;

  const chosenSessionDeployment = (): AwsCredentialDeployment | null =>
    chosenSessionConnection()?.deployment ?? null;

  const fillSessionChoices = (entry: ProviderEntry | null): void => {
    icSession.replaceChildren();
    if (entry !== null) return;
    const available = addableConnections(
      settingsValue() ?? { schemaVersion: 2, providers: [] },
      manualConfiguration,
    );
    if (available.length === 0) {
      icSession.disabled = true;
      return;
    }
    icSession.disabled = false;
    for (const connection of available) {
      const option = document.createElement("option");
      option.value = connection.sessionName;
      option.textContent = connection.sessionName;
      icSession.append(option);
    }
    icSession.value = available[0].sessionName;
  };

  const OTHER_ACCOUNT = "other";
  let candidatesFor = "";
  let accountsFor = "";
  let accountChoices: AssignedAccount[] = [];
  let accountManual = false;

  const connectedEditing = (): string | null => {
    const providerId = editing;
    return providerId !== null &&
      providerId.length > 0 &&
      authStateOf(providerId) === "connected"
      ? providerId
      : null;
  };

  const showAccountChoice = (): void => {
    const text = copy();
    const listed = accountChoices.length > 0;
    icFetchAccountChoiceField.hidden = !listed;
    if (!listed) {
      icFetchAccountField.hidden = false;
      return;
    }
    const typed = icFetchAccount.value.trim();
    const manual =
      accountManual ||
      (typed !== "" &&
        !accountChoices.some((account) => account.accountId === typed));
    icFetchAccountChoice.replaceChildren(
      new Option(text.accountChoicePlaceholder, ""),
      ...accountChoices.map(
        (account) =>
          new Option(
            account.accountName === ""
              ? account.accountId
              : `${account.accountName} (${account.accountId})`,
            account.accountId,
          ),
      ),
      new Option(text.accountChoiceOther, OTHER_ACCOUNT),
    );
    icFetchAccountChoice.value = manual ? OTHER_ACCOUNT : typed;
    icFetchAccountField.hidden = !manual;
  };

  const showRoleChoices = (roles: readonly string[]): void => {
    icFetchRoleChoiceField.hidden = roles.length === 0;
    icFetchRoleChoice.replaceChildren(
      new Option(copy().roleChoicePlaceholder, ""),
      ...roles.map((role) => new Option(role, role)),
    );
    icFetchRoleChoice.value = "";
  };

  const fillRoleCandidates = (): void => {
    const providerId = connectedEditing();
    const accountId = icFetchAccount.value.trim();
    const key = `${providerId ?? ""}|${accountId}`;
    if (providerId === null || options.onListAssignedRoles === undefined) {
      candidatesFor = "";
      showRoleChoices([]);
      return;
    }
    if (!validateIdentityCenterAccountId(accountId)) {
      candidatesFor = "";
      showRoleChoices([]);
      return;
    }
    if (key === candidatesFor) return;
    candidatesFor = key;
    void options.onListAssignedRoles(providerId, accountId).then(
      (roles) => {
        if (candidatesFor !== key) return;
        showRoleChoices(roles ?? []);
      },
      () => undefined,
    );
  };

  const fillAccountChoices = (): void => {
    const providerId = connectedEditing();
    listAfterConnect.hidden = providerId !== null || iniS3Locked;
    if (providerId === null || options.onListAssignedAccounts === undefined) {
      accountsFor = "";
      accountChoices = [];
      showAccountChoice();
      fillRoleCandidates();
      return;
    }
    if (providerId !== accountsFor) {
      accountsFor = providerId;
      accountChoices = [];
      showAccountChoice();
      void options.onListAssignedAccounts(providerId).then(
        (accounts) => {
          if (accountsFor !== providerId) return;
          accountChoices = accounts ?? [];
          showAccountChoice();
        },
        () => undefined,
      );
    }
    fillRoleCandidates();
  };

  icFetchAccount.addEventListener("input", fillRoleCandidates);
  icFetchAccountChoice.addEventListener("change", () => {
    if (icFetchAccountChoice.value === OTHER_ACCOUNT) {
      accountManual = true;
      showAccountChoice();
      icFetchAccount.focus();
      return;
    }
    accountManual = false;
    icFetchAccount.value = icFetchAccountChoice.value;
    showAccountChoice();
    fillRoleCandidates();
  });
  icFetchRoleChoice.addEventListener("change", () => {
    if (icFetchRoleChoice.value === "") return;
    if (s3PerRole.checked) fillS3RowPattern(icFetchRoleChoice.value);
    else icFetchRole.value = icFetchRoleChoice.value;
    icFetchRoleChoice.value = "";
  });

  let methodStartUrl: string | null = null;

  const showMethodNote = (): void => {
    const text = copy();
    const url = methodStartUrl;
    if (url === null || parsePortalStartUrl(url) !== null) {
      icMethodNote.textContent = "";
      icMethodNote.hidden = true;
      icMethodPortal.disabled = false;
    } else {
      icMethodNote.textContent = text.identityCenterPortalNeedsAppAws;
      icMethodNote.hidden = false;
      icMethodPortal.disabled = true;
    }
    if (icMethodPortal.disabled && icMethod.value === "portal-session") {
      icMethod.value = "oidc";
    }
  };

  const showSessionValues = (
    deployment: { startUrl: string; oidcRegion: string } | null,
    sessionName: string | null,
  ): void => {
    const text = copy();
    methodStartUrl = deployment?.startUrl ?? null;
    icSessionSummary.hidden = deployment === null;
    icSessionSummary.textContent =
      deployment === null
        ? ""
        : sessionName === null
          ? text.identityCenterSessionSummary(
              deployment.startUrl,
              deployment.oidcRegion,
            )
          : text.identityCenterSessionSummaryNamed(
              sessionName,
              deployment.startUrl,
              deployment.oidcRegion,
            );
    showMethodNote();
  };

  const applyChosenSession = (): void => {
    icMethod.value = defaultIdentityCenterMethod(
      chosenSessionDeployment()?.startUrl ?? "",
    );
    showSessionValues(chosenSessionDeployment(), null);
    if (s3Region.value.trim() === s3RegionDefault) s3Region.value = "";
    showS3RegionDefault(chosenSessionDeployment()?.oidcRegion ?? "");
  };
  icSession.addEventListener("change", applyChosenSession);

  const fillEditor = (entry: ProviderEntry | null): void => {
    nameInput.value = entry?.name ?? "";
    kindSelect.value = entry?.kind ?? "s3";
    kindSelect.disabled = entry !== null;
    const projectTaken = entries().some(
      (item) => item.id === PROJECT_PROVIDER_ID,
    );
    projectKindOption.disabled = entry === null && projectTaken;
    projectKindOption.hidden = projectKindOption.disabled;
    const sources: readonly SelectableProviderSourceKind[] =
      entry?.kind === "s3" ? entry.sources : ["identity-center"];
    for (const [kind, toggle] of sourceToggles)
      toggle.input.checked = sources.includes(kind);
    fillSessionChoices(entry);
    s3Region.value =
      entry?.kind === "s3" && entry.bucket.length > 0 ? entry.region : "";
    showS3RegionDefault(
      (entry?.kind === "s3" ? entry.awsDeployment : chosenSessionDeployment())
        ?.oidcRegion ?? "",
    );
    icMethod.value =
      entry?.kind === "s3"
        ? identityCenterMethodOf(entry.awsDeployment)
        : defaultIdentityCenterMethod(
            chosenSessionDeployment()?.startUrl ?? "",
          );
    showSessionValues(
      entry?.kind === "s3" ? entry.awsDeployment : chosenSessionDeployment(),
      entry?.kind === "s3" ? entry.derivedFrom : null,
    );
    const identity = entry?.kind === "s3" ? entry.fetchIdentity : null;
    icFetchAccount.value = identity?.accountId ?? "";
    fillS3Fields(
      entry?.kind === "s3" && entry.bucket.length > 0 ? entry : null,
      identity?.rolePatterns ?? [],
    );
    candidatesFor = "";
    accountsFor = "";
    accountChoices = [];
    accountManual = false;
    loopbackUrl.value = entry?.kind === "loopback" ? entry.endpoint : "";
    const connection = iniConnectionOf(entry);
    const writeBack = writeBackOf(entry);
    const kinds =
      writeBack === null && connection !== null && sessionUsable(connection)
        ? sessionSourceKinds(connection)
        : null;
    iniS3Locked =
      connection !== null &&
      kinds !== null &&
      kinds.includes("s3") &&
      connection.s3.kind === "declared";
    iniSourcesLocked =
      connection !== null &&
      kinds !== null &&
      connection.sources.kind === "declared";
    if (
      connection !== null &&
      iniS3Locked &&
      connection.s3.kind === "declared"
    ) {
      const { source } = connection.s3;
      const s3Toggle = sourceToggles.get("s3");
      if (s3Toggle) s3Toggle.input.checked = true;
      s3Region.value = source.region;
      showS3RegionDefault(source.region);
      icFetchAccount.value = source.accountId;
      fillS3Fields(source, source.rolePatterns);
    }
    if (kinds !== null && iniSourcesLocked)
      for (const [kind, toggle] of sourceToggles)
        toggle.input.checked = kinds.includes(kind);
    const sessionNote = [
      writeBack !== null
        ? copy().iniWriteBack(writeBack.from)
        : connection !== null && (iniS3Locked || iniSourcesLocked)
          ? copy().iniS3Declared(connection.sessionName)
          : "",
      connection === null
        ? ""
        : describeIniSessionProblems(copy(), sessionProblems(connection)),
    ]
      .filter((part) => part !== "")
      .join(" ");
    iniS3Note.textContent = sessionNote;
    iniS3Note.hidden = sessionNote === "";
    showKindFields();
    fillAccountChoices();
  };
  const editorSnapshot = (): string =>
    JSON.stringify([
      nameInput.value,
      kindSelect.value,
      selectedSourceKinds().join(","),
      s3Uri.value,
      s3Region.value,
      icSession.value,
      icMethod.value,
      icFetchAccount.value,
      icFetchRole.value,
      s3PerRole.checked ? s3RowValues : null,
      loopbackUrl.value,
    ]);
  const editorDirty = (): boolean => editorSnapshot() !== editorBaseline;
  const applyMode = (): void => {
    view.hidden = mode === "edit";
    editor.hidden = mode !== "edit";
  };

  const focusEditorPrimary = (): void => {
    if (kindSelect.value === "project" || addingWithoutSession())
      kindSelect.focus();
    else if (kindSelect.value === "s3")
      (adding() ? icSession : icMethod).focus();
    else nameInput.focus();
  };

  const openEditor = (providerId: string, trigger?: HTMLElement): void => {
    clearFieldErrors();
    editing = providerId;
    statusProviderId = providerId.length > 0 ? providerId : null;
    setStatus("");
    returnFocusTo = trigger ?? addProvider;
    const entry = providerId.length > 0 ? entryOf(providerId) : null;
    const text = copy();
    mode = entry ? "view" : "edit";
    dialogTitle.textContent = entry ? text.detailsTitle : text.editorAddTitle;
    fillEditor(entry);
    editorBaseline = editorSnapshot();
    renderSummary();
    applyMode();
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.open = true;
    if (entry) dialog.focus();
    else focusEditorPrimary();
  };

  const releaseEditor = (): void => {
    editing = null;
    mode = "view";
    clearFieldErrors();
    renderSummary();
    applyMode();
    returnFocusTo?.focus();
    returnFocusTo = null;
  };
  const closeEditor = (): void => {
    if (typeof dialog.close === "function") dialog.close();
    else dialog.open = false;
    if (editing !== null) releaseEditor();
  };
  dialog.addEventListener("close", () => {
    if (editing !== null) releaseEditor();
  });

  const enterEdit = (): void => {
    if (editingEntry() === null) return;
    clearFieldErrors();
    mode = "edit";
    editorBaseline = editorSnapshot();
    applyMode();
    focusEditorPrimary();
  };
  const leaveEdit = (): void => {
    const entry = editingEntry();
    if (!entry) {
      closeEditor();
      return;
    }
    fillEditor(entry);
    clearFieldErrors();
    editorBaseline = editorSnapshot();
    mode = "view";
    applyMode();
    editEntry.focus();
  };
  const closeDiscard = (): void => {
    if (typeof discardDialog.close === "function") discardDialog.close();
    else discardDialog.open = false;
  };
  const requestDiscard = (): void => {
    discarding = true;
    if (typeof discardDialog.showModal === "function")
      discardDialog.showModal();
    else discardDialog.open = true;
    keepEditing.focus();
  };
  const requestLeaveEdit = (): void => {
    if (!editorDirty()) {
      leaveEdit();
      return;
    }
    requestDiscard();
  };
  discardDialog.addEventListener("close", () => {
    if (!discarding) return;
    discarding = false;
    focusEditorPrimary();
  });
  keepEditing.addEventListener("click", () => {
    closeDiscard();
  });
  confirmDiscard.addEventListener("click", () => {
    discarding = false;
    closeDiscard();
    leaveEdit();
  });
  dialog.addEventListener("cancel", (event) => {
    if (mode !== "edit" || !editorDirty()) return;
    event.preventDefault();
    requestDiscard();
  });
  closeDetails.addEventListener("click", () => {
    if (mode === "edit" && editorDirty()) {
      requestDiscard();
      return;
    }
    closeEditor();
  });

  const setBusy = (next: boolean): void => {
    busy = next;
    if (!refreshing) {
      runningProviderId = next ? statusProviderId : null;
      renderRunning();
    }
    cancelEntry.disabled = next;
    disconnectEntry.disabled = next;
    confirmRemove.disabled = next;
    keepEditing.disabled = next;
    confirmDiscard.disabled = next;
    addProvider.disabled = next || entries().length >= MAX_PROVIDER_ENTRIES;
    refreshAllButton.disabled = next || entries().length === 0;
    applyEntryLocks();
    for (const button of Array.from(
      list.querySelectorAll<HTMLButtonElement>("button"),
    ))
      button.disabled = next || lockedRowButtons.has(button);
    for (const button of Array.from(
      portalTabs.querySelectorAll<HTMLButtonElement>("button"),
    ))
      button.disabled = next;
    confirmPortal.disabled = next;
  };

  const publish = async (providers: ProviderEntry[]): Promise<boolean> => {
    setBusy(true);
    try {
      const saved = await options.onSave(providers);
      if (!saved) {
        setStatus(failureText(copy(), "PROVIDER_SAVE_REFUSED"), true);
        return false;
      }
      state = loaded(saved);
      renderList();
      return true;
    } finally {
      setBusy(false);
    }
  };

  const writeManualBack = async (
    text: string,
    failed: (text: ProviderCopy) => string,
  ): Promise<void> => {
    setBusy(true);
    const applied = await Promise.resolve()
      .then(() => options.onManualWriteBack?.(text))
      .then(
        (result) => result === true,
        () => false,
      );
    setBusy(false);
    if (!applied) setStatus(failed(copy()), true);
  };

  const projectWriteOf = (enabled: boolean): SettingsWriteBack | null =>
    options.onManualWriteBack !== undefined && appliedText !== null
      ? writeAwsProjectsBack(appliedText, enabled)
      : null;
  const settingsWriteFailed = (text: ProviderCopy): string =>
    text.iniSettingsWriteBackFailed("sws-settings");

  const enableEntry = async (providerId: string): Promise<boolean> => {
    const write =
      entryOf(providerId)?.kind === "project" ? projectWriteOf(true) : null;
    if (write !== null && !write.ok) {
      statusProviderId = providerId;
      setStatus(copy().iniSettingsWriteBackRefused(write.section), true);
      return false;
    }
    const next = entries().map((candidate) =>
      candidate.id === providerId ? { ...candidate, enabled: true } : candidate,
    );
    if (!(await publish(next))) return false;
    setStatus(copy().success, false);
    if (write?.ok && write.text !== null)
      await writeManualBack(write.text, settingsWriteFailed);
    return true;
  };

  const switchToOidc = async (providerId: string): Promise<boolean> => {
    const next = entries().map((candidate) =>
      candidate.id === providerId && candidate.kind === "s3"
        ? {
            ...candidate,
            awsDeployment: withIdentityCenterMethod(
              candidate.awsDeployment,
              "oidc",
            ),
          }
        : candidate,
    );
    if (!(await publish(next))) return false;
    setStatus(copy().portalSwitchedToOidc, false);
    return true;
  };

  const applyEnabled = async (): Promise<void> => {
    const entry = editingEntry();
    if (!entry) return;
    const enabled = enabledToggle.checked;
    statusProviderId = entry.id;
    const next = entries().map((candidate) => {
      if (candidate.id !== entry.id) return candidate;
      return candidate.kind === "s3"
        ? { ...candidate, enabled }
        : { ...candidate, enabled };
    });
    if (await publish(next)) {
      setStatus(copy().success, false);
      return;
    }
    enabledToggle.checked = entry.enabled;
  };
  enabledToggle.addEventListener("change", () => {
    void applyEnabled();
  });

  const refreshEntry = async (
    refresh: (providerId: string) => Promise<ProviderRefreshOutcome>,
    providerId: string,
    text: ProviderCopy,
  ): Promise<boolean> => {
    runningProviderId = providerId;
    rowStatus.set(providerId, { text: text.refreshRunning, alert: false });
    renderStatus();
    let outcome: ProviderRefreshOutcome;
    try {
      outcome = await refresh(providerId);
    } catch {
      outcome = {
        ok: false,
        text: failureText(text, "TEMPORARILY_UNAVAILABLE"),
      };
    }
    rowStatus.set(providerId, { text: outcome.text, alert: !outcome.ok });
    renderStatus();
    return outcome.ok;
  };

  const fetchAdded = async (providerId: string): Promise<void> => {
    const refresh = options.onRefreshProvider;
    if (!refresh || refreshing) return;
    const text = copy();
    refreshing = true;
    setBusy(true);
    try {
      await refreshEntry(refresh, providerId, text);
    } finally {
      runningProviderId = null;
      refreshing = false;
      setBusy(false);
      renderStatus();
      await options.onRefreshSettled?.();
    }
  };

  const refreshAll = async (): Promise<void> => {
    const refresh = options.onRefreshProvider;
    if (!refresh || refreshing) return;
    const text = copy();
    const all = entries();
    const targets = all.filter((entry) => entry.enabled);
    const skipped = all.length - targets.length;
    rowStatus.clear();
    statusProviderId = null;
    for (const entry of all)
      if (!entry.enabled)
        rowStatus.set(entry.id, { text: text.refreshSkipped, alert: false });
    if (targets.length === 0) {
      listStatusText = text.refreshNone;
      listStatusAlert = true;
      renderStatus();
      return;
    }
    listStatusText = text.loading;
    listStatusAlert = false;
    renderStatus();
    refreshing = true;
    setBusy(true);
    let ok = 0;
    let failed = 0;
    try {
      for (const entry of targets) {
        if (await refreshEntry(refresh, entry.id, text)) ok += 1;
        else failed += 1;
      }
    } finally {
      runningProviderId = null;
      refreshing = false;
      setBusy(false);
      listStatusText = text.refreshSummary({ ok, failed, skipped });
      listStatusAlert = failed > 0;
      renderStatus();
      await options.onRefreshSettled?.();
    }
  };
  refreshAllButton.addEventListener("click", () => {
    void refreshAll();
  });

  const sessionRemovalOf = (
    entry: ProviderEntry,
  ): { session: string; removal: ProviderSessionRemoval } | null =>
    options.onManualWriteBack !== undefined &&
    appliedText !== null &&
    entry.kind === "s3" &&
    entry.derivedFrom !== null
      ? {
          session: entry.derivedFrom,
          removal: removeProviderSession(appliedText, entry.derivedFrom),
        }
      : null;

  const removeEntry = async (providerId: string): Promise<void> => {
    const entry = entryOf(providerId);
    if (!entry) return;
    const plan = sessionRemovalOf(entry);
    if (plan !== null && !plan.removal.ok) {
      statusProviderId = providerId;
      setStatus(copy().iniWriteBackRefused(plan.removal.sessionName), true);
      return;
    }
    const projectWrite =
      entry.kind === "project" ? projectWriteOf(false) : null;
    if (projectWrite !== null && !projectWrite.ok) {
      statusProviderId = providerId;
      setStatus(copy().iniSettingsWriteBackRefused(projectWrite.section), true);
      return;
    }
    if (editing === providerId) closeEditor();
    if (statusProviderId === providerId) statusProviderId = null;
    if (
      !(await publish(
        entries().filter((candidate) => candidate.id !== providerId),
      ))
    )
      return;
    if (plan?.removal.ok && plan.removal.text !== null) {
      const session = plan.session;
      await writeManualBack(plan.removal.text, (text) =>
        text.iniWriteBackFailed(session),
      );
    }
    if (projectWrite?.ok && projectWrite.text !== null)
      await writeManualBack(projectWrite.text, settingsWriteFailed);
  };

  const closeRemoveDialog = (): void => {
    if (typeof removeDialog.close === "function") removeDialog.close();
    else removeDialog.open = false;
  };
  const releaseRemoveDialog = (): void => {
    const pending = pendingRemoval;
    pendingRemoval = null;
    pending?.returnFocusTo?.focus();
  };
  removeDialog.addEventListener("close", () => {
    if (pendingRemoval !== null) releaseRemoveDialog();
  });
  const requestRemoval = (providerId: string, trigger?: HTMLElement): void => {
    const entry = entryOf(providerId);
    if (!entry) return;
    const text = copy();
    pendingRemoval = { providerId, returnFocusTo: trigger ?? null };
    const shown = providerEntryDisplayName(text, entry);
    const removal = sessionRemovalOf(entry);
    removeMessage.textContent =
      removal !== null && removal.removal.ok && removal.removal.text !== null
        ? `${text.providerRemoveConfirm(shown)} ${text.providerRemoveSession(removal.session)}`
        : text.providerRemoveConfirm(shown);
    confirmRemove.setAttribute(
      "aria-label",
      `${text.providerRemove}: ${shown}`,
    );
    if (typeof removeDialog.showModal === "function") removeDialog.showModal();
    else removeDialog.open = true;
    cancelRemove.focus();
  };
  cancelRemove.addEventListener("click", () => {
    closeRemoveDialog();
    if (pendingRemoval !== null) releaseRemoveDialog();
  });
  disconnectEntry.addEventListener("click", () => {
    const providerId = editing;
    if (providerId === null || providerId.length === 0) return;
    closeEditor();
    statusProviderId = providerId;
    renderStatus();
    options.onSelect?.(providerId);
    options.onDisconnect?.(providerId);
  });
  removeEntryButton.addEventListener("click", () => {
    const providerId = editing;
    if (providerId === null || providerId.length === 0) return;
    const trigger = returnFocusTo;
    closeEditor();
    requestRemoval(providerId, trigger ?? undefined);
  });
  confirmRemove.addEventListener("click", () => {
    const pending = pendingRemoval;
    closeRemoveDialog();
    if (pendingRemoval !== null) releaseRemoveDialog();
    if (pending) void removeEntry(pending.providerId);
  });

  interface EditorPlan {
    providerId: string | null;
    saved: ProviderEntry;
    next: ProviderEntry[];
    manualWrite: {
      text: string;
      failed: (text: ProviderCopy) => string;
    } | null;
    requested: { bucket: string; key: string; region: string } | null;
  }

  const planEditor = (deferS3: boolean): EditorPlan | null => {
    if (editing === null) return null;
    clearFieldErrors();
    const text = copy();
    const providerId = editing.length > 0 ? editing : null;
    const kind = kindSelect.value as ProviderEntryKind;
    if (kind === "loopback" && nameInput.value.trim().length === 0) {
      reportFieldError(nameInput);
      return null;
    }
    let s3: { bucket: string; key: S3ObjectKey; region: string } | null = null;
    let deployment = null;
    let fetchIdentity: ProviderFetchIdentity | null = null;
    let name = nameInput.value;
    const sources: SelectableProviderSourceKind[] = deferS3
      ? ["identity-center"]
      : selectedSourceKinds();
    if (kind === "s3") {
      if (sources.length === 0) {
        sourcesError.textContent = text.providerSourcesRequired;
        setStatus(text.providerSourcesRequired, true);
        sourceToggles.get("identity-center")?.input.focus();
        return null;
      }
      const existingEntry = editingEntry();
      const session = chosenSessionConnection();
      const chosen =
        existingEntry?.kind === "s3"
          ? existingEntry.awsDeployment
          : (session?.deployment ?? null);
      if (chosen === null) {
        setStatus(text.identityCenterNoSession, true);
        icSession.focus();
        return null;
      }
      if (providerId === null && session !== null)
        name = derivedProviderName(session);
      const chosenMethod = (): IdentityCenterMethod =>
        icMethod.value === "portal-session" ? "portal-session" : "oidc";
      const s3RowsRead =
        s3PerRole.checked && sources.includes("s3")
          ? s3Rows.slice(0, s3RowValues.length)
          : null;
      const keptPatterns =
        s3PerRole.checked && s3RowsRead === null
          ? ((existingEntry?.kind === "s3"
              ? existingEntry.fetchIdentity?.rolePatterns
              : undefined) ?? [])
          : null;
      const badPattern = s3RowsRead?.find(
        (row) => !validateRolePattern(row.pattern.value.trim()),
      )?.pattern;
      const identityCenter = identityCenterDeploymentFromValues({
        startUrl: chosen.startUrl,
        oidcRegion: chosen.oidcRegion,
        accountId:
          deferS3 || keptPatterns?.length === 0 ? "" : icFetchAccount.value,
        roleName: deferS3
          ? ""
          : keptPatterns !== null
            ? formatRolePatterns(keptPatterns)
            : (s3RowsRead?.map((row) => row.pattern.value).join(",") ??
              icFetchRole.value),
        readsS3: sources.includes("s3"),
      });
      if (!identityCenter.ok) {
        reportFieldError(
          identityCenter.field === "accountId" && icFetchAccountField.hidden
            ? icFetchAccountChoice
            : identityCenter.field === "roleName" && badPattern
              ? badPattern
              : identityCenterControls[identityCenter.field],
        );
        return null;
      }
      if (badPattern) {
        reportFieldError(badPattern);
        return null;
      }
      deployment = withIdentityCenterMethod(
        identityCenter.deployment,
        chosenMethod(),
      );
      fetchIdentity = identityCenter.fetchIdentity;
      if (!sources.includes("s3")) {
        s3 =
          existingEntry?.kind === "s3" &&
          existingEntry.bucket.length > 0 &&
          (typeof existingEntry.key === "string" ||
            fetchIdentity?.rolePatterns.join() ===
              existingEntry.fetchIdentity?.rolePatterns.join())
            ? {
                bucket: existingEntry.bucket,
                key: existingEntry.key,
                region: existingEntry.region,
              }
            : null;
      } else {
        const urls = s3RowsRead?.map((row) => row.url) ?? [s3Uri];
        const located = readS3Locations(urls.map((url) => url.value.trim()));
        if (!located.ok) {
          reportFieldError(
            urls[located.index],
            located.problem === "urls-differ" ? text.s3UrlsDiffer : undefined,
          );
          return null;
        }
        const key = s3ObjectKeyOf(located.keys);
        const unknownVariable = located.keys.findIndex(
          (candidate) => invalidS3KeyVariable(candidate) !== null,
        );
        if (typeof key !== "string" && unknownVariable >= 0) {
          reportFieldError(urls[unknownVariable]);
          return null;
        }
        const region =
          located.region ?? (s3Region.value.trim() || s3RegionDefault);
        if (!isCommercialAwsRegion(region)) {
          reportFieldError(s3Region);
          return null;
        }
        s3 = { bucket: located.bucket, key, region };
      }
    } else if (
      kind === "loopback" &&
      !parseExactLoopbackEndpoint(loopbackUrl.value.trim())
    ) {
      reportFieldError(loopbackUrl);
      return null;
    }
    const current = editingEntry();
    const built = buildProviderEntry(
      {
        id: providerId,
        name,
        kind,
        enabled: current?.enabled ?? true,
        sources,
        s3,
        deployment,
        fetchIdentity,
        endpoint: loopbackUrl.value,
        derivedFrom:
          kind !== "s3"
            ? null
            : current === null
              ? (chosenSessionConnection()?.sessionName ?? null)
              : current.kind === "s3"
                ? current.derivedFrom
                : null,
        sessionTags:
          current?.kind === "s3" && current.derivedFrom !== null
            ? current.sessionTags
            : undefined,
      },
      entries().map((entry) => entry.id),
    );
    if (!built) {
      reportFieldError(nameInput);
      return null;
    }
    let saved: ProviderEntry = built;
    let manualWrite: EditorPlan["manualWrite"] = null;
    const refuseName = (message: string): void => {
      showFieldError(nameInput, message);
      setStatus(message, true);
      nameInput.focus();
    };
    if (options.onManualWriteBack !== undefined && appliedText !== null) {
      const list =
        providerId === null
          ? [...entries(), built]
          : entries().map((entry) => (entry.id === providerId ? built : entry));
      const plan = planProviderSave(appliedText, list, current, built);
      if (plan.kind === "refuse") {
        if (plan.reason === "name-taken")
          refuseName(text.iniSessionNameTaken(plan.sessionName));
        else if (plan.reason === "name-unusable")
          refuseName(text.iniSessionNameUnusable);
        else setStatus(text.iniWriteBackRefused(plan.sessionName), true);
        return null;
      }
      saved = plan.entry;
      if (plan.kind === "write")
        manualWrite = {
          text: plan.text,
          failed: (text) => text.iniWriteBackFailed(plan.sessionName),
        };
    }
    if (providerId === null && saved.kind === "project") {
      const write = projectWriteOf(true);
      if (write !== null && !write.ok) {
        setStatus(text.iniSettingsWriteBackRefused(write.section), true);
        return null;
      }
      if (write?.ok && write.text !== null)
        manualWrite = { text: write.text, failed: settingsWriteFailed };
    }
    if (manualWrite === null) {
      const connection =
        providerId === null
          ? chosenSessionConnection()
          : iniConnectionOf(saved);
      saved =
        saved.kind === "s3" && connection !== null
          ? applySessionDeclarations(saved, connection)
          : saved;
    }
    let next =
      providerId === null
        ? [...entries(), saved]
        : entries().map((entry) => (entry.id === providerId ? saved : entry));
    if (
      manualWrite === null &&
      appliedText !== null &&
      saved.kind === "s3" &&
      saved.derivedFrom === null
    ) {
      const savedId = saved.id;
      next = linkSameNamedProviders(
        {
          ...(settingsValue() ?? defaultProviderIntegrationSettings()),
          providers: next,
        },
        manualConfiguration,
      ).settings.providers;
      saved = next.find((entry) => entry.id === savedId) ?? saved;
    }
    const requested =
      saved.kind === "s3" && saved.sources.includes("s3")
        ? {
            bucket: saved.bucket,
            key: s3ObjectKeyList(saved.key)[0],
            region: saved.region,
          }
        : null;
    return { providerId, saved, next, manualWrite, requested };
  };

  const refuseS3Location = (
    grant: Exclude<S3LocationGrant, { kind: "granted" }>,
  ): void => {
    const text = copy();
    if (grant.kind === "denied") {
      setStatus(failureText(text, "PERMISSION_DENIED"), true);
      return;
    }
    if (grant.kind === "elsewhere") {
      const message = text.bucketRegionElsewhere(grant.region);
      showFieldError(s3Region, message);
      regionRefusal = message;
      setStatus(message, true);
      s3Region.focus();
      return;
    }
    setStatus(text.bucketRegionUnverified, true);
  };

  const commitEditor = async (): Promise<void> => {
    const plan = planEditor(false);
    if (plan === null) return;
    const { providerId, saved, next, manualWrite, requested } = plan;
    if (requested !== null) {
      setBusy(true);
      const grant = await grantS3Location(requested, (origin) =>
        returnHostPermissions([origin], settingsValue(), hostPermissions),
      );
      setBusy(false);
      if (grant.kind !== "granted") {
        refuseS3Location(grant);
        return;
      }
    }
    if (await publish(next)) {
      statusProviderId = saved.id;
      setStatus(copy().success, false);
      closeEditor();
      options.onSelect?.(saved.id);
      if (providerId === null && saved.kind === "project")
        await fetchAdded(saved.id);
      if (manualWrite !== null)
        await writeManualBack(manualWrite.text, manualWrite.failed);
    } else if (requested !== null)
      await returnHostPermissions(
        [exactS3PermissionOrigin(requested)],
        settingsValue(),
        hostPermissions,
      );
  };

  const followAdded = (providerId: string, keep: () => void): void => {
    const entry = entryOf(providerId);
    if (entry === null || editing !== "") return;
    editing = providerId;
    statusProviderId = providerId;
    dialogTitle.textContent = copy().detailsTitle;
    fillEditor(entry);
    editorBaseline = editorSnapshot();
    keep();
    mode = "edit";
    renderSummary();
    applyMode();
  };

  const keepS3Intent = (): (() => void) => {
    const uri = s3Uri.value;
    const region = s3Region.value;
    const regionManual = s3RegionManual;
    const account = icFetchAccount.value;
    const role = icFetchRole.value;
    const perRole = s3PerRole.checked;
    const rows = s3RowValues.map((row) => ({ ...row }));
    return () => {
      const toggle = sourceToggles.get("s3");
      if (toggle) toggle.input.checked = true;
      s3Uri.value = uri;
      s3Region.value = region;
      s3RegionManual = regionManual;
      icFetchAccount.value = account;
      icFetchRole.value = role;
      s3PerRole.checked = perRole;
      s3RowValues = rows;
      showS3Rows();
      showS3RegionChoice();
      showSourceFields();
      fillAccountChoices();
    };
  };

  const saveGranted = async (
    {
      saved,
      next,
      manualWrite,
    }: Pick<EditorPlan, "saved" | "next" | "manualWrite">,
    giveBack: () => Promise<unknown>,
    onSaved: () => void,
  ): Promise<void> => {
    if (!(await publish(next))) {
      await giveBack();
      return;
    }
    statusProviderId = saved.id;
    setStatus(copy().success, false);
    onSaved();
    if (manualWrite !== null)
      await writeManualBack(manualWrite.text, manualWrite.failed);
    const attempt = await connectGranted(saved.id);
    if (!attempt.ok && attempt.text !== "") {
      statusProviderId = saved.id;
      setStatus(attempt.text, attempt.alert);
    }
  };

  const saveAndConnect = (): void => {
    if (editing !== "" || busy) return;
    const s3Intended = selectedSourceKinds().includes("s3");
    const deferS3 =
      s3Intended &&
      (icFetchAccount.value.trim() === "" ||
        (s3PerRole.checked
          ? s3RowValues.some((row) => row.pattern.trim() === "")
          : icFetchRole.value.trim() === ""));
    const plan = planEditor(deferS3);
    if (plan === null) return;
    const { saved, next, manualWrite, requested } = plan;
    const permission = ensureConnectPermissions(
      connectPermissionOrigins(
        {
          ...(settingsValue() ?? defaultProviderIntegrationSettings()),
          providers: next,
        },
        saved.id,
      ),
      permissions,
    );
    const keep = deferS3 ? keepS3Intent() : null;
    setBusy(true);
    void (async () => {
      const granted = await permission;
      if (!granted.ok) {
        setBusy(false);
        setStatus(failureText(copy(), granted.code), true);
        return;
      }
      const giveBack = (): Promise<unknown> =>
        returnHostPermissions(
          granted.requested,
          settingsValue(),
          hostPermissions,
        );
      if (requested !== null) {
        const check = await checkS3BucketRegion(requested);
        if (check.kind !== "here") {
          setBusy(false);
          await giveBack();
          refuseS3Location(check);
          return;
        }
      }
      setBusy(false);
      await saveGranted({ saved, next, manualWrite }, giveBack, () => {
        if (keep !== null) followAdded(saved.id, keep);
        else closeEditor();
      });
    })();
  };

  addProvider.addEventListener("click", () => {
    openEditor("", addProvider);
  });

  const planPortal = (
    offer: PortalOffer,
  ): Pick<EditorPlan, "saved" | "next" | "manualWrite"> | null => {
    const settings = settingsValue();
    const name =
      offer.sessionName ??
      portalSessionName(offer.startUrl, entries(), manualConfiguration);
    const blank = (appliedText ?? "").trim() === "";
    if (!blank && manualConfiguration === null) {
      setStatus(copy().iniWriteBackRefused(name), true);
      return null;
    }
    const raw = blank
      ? portalSessionIni(name, offer.startUrl)
      : (appliedText ?? "");
    const deployment =
      offer.sessionName === null
        ? portalDeploymentOf(offer.startUrl)
        : (addableConnections(
            settings ?? defaultProviderIntegrationSettings(),
            manualConfiguration,
          ).find((connection) => connection.sessionName === offer.sessionName)
            ?.deployment ?? null);
    if (deployment === null) return null;
    const built = buildProviderEntry(
      {
        id: null,
        name,
        kind: "s3",
        enabled: true,
        sources: ["identity-center"],
        s3: null,
        deployment: withIdentityCenterMethod(
          deployment,
          defaultIdentityCenterMethod(deployment.startUrl),
        ),
        fetchIdentity: null,
        endpoint: "",
        derivedFrom: blank ? name : offer.sessionName,
      },
      entries().map((entry) => entry.id),
    );
    if (built === null) return null;
    const plan = planProviderSave(raw, [...entries(), built], null, built);
    if (plan.kind === "refuse") {
      setStatus(copy().iniWriteBackRefused(plan.sessionName), true);
      return null;
    }
    return {
      saved: plan.entry,
      next: [...entries(), plan.entry],
      manualWrite:
        plan.kind === "write" || blank
          ? {
              text: plan.kind === "write" ? plan.text : raw,
              failed: (text) => text.iniWriteBackFailed(name),
            }
          : null,
    };
  };

  const addPortal = (offer: PortalOffer): void => {
    if (busy) return;
    statusProviderId = null;
    if (entries().length >= MAX_PROVIDER_ENTRIES) {
      setStatus(copy().providerListFull(MAX_PROVIDER_ENTRIES), true);
      return;
    }
    const plan = planPortal(offer);
    if (plan === null) return;
    const permission = ensureConnectPermissions(
      connectPermissionOrigins(
        {
          ...(settingsValue() ?? defaultProviderIntegrationSettings()),
          providers: plan.next,
        },
        plan.saved.id,
      ),
      permissions,
    );
    setBusy(true);
    void (async () => {
      const granted = await permission;
      setBusy(false);
      if (!granted.ok) {
        setStatus(failureText(copy(), granted.code), true);
        return;
      }
      await saveGranted(
        plan,
        () =>
          returnHostPermissions(
            granted.requested,
            settingsValue(),
            hostPermissions,
          ),
        () => undefined,
      );
    })();
  };

  const openRequestedPortal = async (startUrl: string): Promise<void> => {
    const dismissed =
      (await options.portalDismissals?.read().catch(() => [])) ?? [];
    const [offer] = portalOffersOf([startUrl], dismissed);
    if (offer === undefined || offer.startUrl !== startUrl || busy) return;
    requestedOffer = offer;
    portalMessage.textContent = copy().portalTabDialogMessage(startUrl);
    if (typeof portalDialog.showModal === "function") portalDialog.showModal();
    else portalDialog.open = true;
    confirmPortal.focus();
  };
  const closePortalDialog = (): void => {
    if (typeof portalDialog.close === "function") portalDialog.close();
    else portalDialog.open = false;
  };
  cancelPortal.addEventListener("click", closePortalDialog);
  confirmPortal.addEventListener("click", () => {
    const offer = requestedOffer;
    closePortalDialog();
    if (offer !== null) addPortal(offer);
  });
  editEntry.addEventListener("click", () => {
    enterEdit();
  });
  cancelEntry.addEventListener("click", () => {
    requestLeaveEdit();
  });
  saveEntry.addEventListener("click", () => {
    if (addingS3()) saveAndConnect();
    else void commitEditor();
  });
  kindSelect.addEventListener("change", () => {
    clearFieldErrors();
    showKindFields();
  });
  for (const toggle of sourceToggles.values())
    toggle.input.addEventListener("change", () => {
      sourcesError.textContent = "";
      showSourceFields();
    });
  editor.addEventListener("submit", (event) => {
    event.preventDefault();
  });

  const setLocale = (next: Locale): void => {
    locale = next;
    const text = copy();
    title.textContent = text.sectionProvider;
    intro.textContent = text.providersIntro;
    titleHelp.setText(
      text.helpButtonLabel(text.sectionProvider),
      text.providersHelp,
    );
    listGuide.setLocale(locale);
    dialogGuide.setLocale(locale);
    settingsTitle.textContent = text.providerSettingsTitle;
    detectCaption.textContent = text.detectOpenPortalsLabel;
    detectHelp.textContent = text.detectOpenPortalsHelp;
    cacheAge.setLocale(locale);
    statusScope.textContent = text.listStatusScope;
    addProvider.textContent = text.providerAdd;
    refreshAllButton.textContent = text.refreshAll;
    cancelEntry.textContent = text.cancel;
    editEntry.textContent = text.detailsEdit;
    closeLabel.textContent = text.detailsClose;
    enabledCaption.textContent = text.providerEnabled;
    enabledHelp.textContent = text.providerEnabledHelp;
    discardTitle.textContent = text.discardTitle;
    discardMessage.textContent = text.discardMessage;
    keepEditing.textContent = text.discardKeep;
    confirmDiscard.textContent = text.discardConfirm;
    removeTitle.textContent = text.providerRemoveTitle;
    cancelRemove.textContent = text.cancel;
    confirmRemove.textContent = text.providerRemove;
    const removing =
      pendingRemoval === null ? null : entryOf(pendingRemoval.providerId);
    if (removing)
      removeMessage.textContent = text.providerRemoveConfirm(
        providerEntryDisplayName(text, removing),
      );
    sourcesCaption.textContent = text.providerSources;
    sourcesHelp.setText(
      text.helpButtonLabel(text.providerSources),
      text.providerSourcesHelp,
    );
    for (const [kind, toggle] of sourceToggles)
      toggle.caption.textContent = providerSourceKindLabel(text, kind);
    identityCenterTitle.textContent = text.sectionIdentityCenter;
    editorTitle.textContent = text.detailsSettingsTitle;
    disconnectEntry.textContent = text.disconnect;
    removeEntryButton.textContent = text.providerRemove;
    dialogTitle.textContent =
      editing !== null && editing.length > 0
        ? text.detailsTitle
        : text.editorAddTitle;
    for (const option of Array.from(kindSelect.options))
      option.textContent = providerKindLabel(
        text,
        option.value as ProviderEntryKind,
      );
    icMethodPortal.textContent = text.identityCenterMethodPortal;
    icMethodOidc.textContent = text.identityCenterMethodOidc;
    const captions: Array<[HTMLElement, string, string, string]> = [
      [nameInput, text.providerName, text.providerNameHelp, ""],
      [kindSelect, text.providerKind, "", text.projectKindHelp],
      [s3Uri, text.uri, text.uriHelp, ""],
      [s3RegionChoice, text.s3Region, text.s3RegionHelp, ""],
      [s3Region, text.s3RegionTyped, "", ""],
      [
        icSession,
        text.identityCenterSession,
        "",
        text.identityCenterSessionHelp,
      ],
      [icMethod, text.identityCenterMethod, text.identityCenterMethodHelp, ""],
      [icFetchAccountChoice, text.accountChoice, "", ""],
      [icFetchAccount, text.accountId, "", text.accountIdHelp],
      [icFetchRoleChoice, text.roleChoice, "", ""],
      [icFetchRole, text.roleName, text.roleNameHelp, text.roleNameNote],
      [loopbackUrl, text.loopback, "", ""],
      ...s3Rows.flatMap(
        (row, index): Array<[HTMLElement, string, string, string]> => [
          [row.pattern, `${text.roleName} ${index + 1}`, "", ""],
          [row.url, `${text.uri} ${index + 1}`, "", ""],
        ],
      ),
    ];
    for (const [control, caption, help, note] of captions) {
      const entry = fields.get(control);
      if (!entry) continue;
      entry.caption.textContent = caption;
      entry.help?.setText(text.helpButtonLabel(caption), help);
      if (entry.note) entry.note.textContent = note;
    }
    s3PerRoleCaption.textContent = text.s3UrlPerRole;
    s3RowNote.textContent = text.s3UrlPerRoleNote;
    s3RowAdd.textContent = text.s3UrlRowAdd;
    for (const [index, row] of s3Rows.entries()) {
      row.remove.textContent = text.providerRemove;
      row.remove.setAttribute(
        "aria-label",
        `${text.providerRemove}: ${text.roleName} ${index + 1}`,
      );
    }
    loopbackUrl.placeholder = text.loopbackHelp;
    noSessionNote.textContent = text.identityCenterNoSession;
    portalTitle.textContent = text.portalTabDialogTitle;
    confirmPortal.textContent = text.portalTabAdd;
    cancelPortal.textContent = text.cancel;
    listAfterConnect.textContent = text.s3ListAfterConnect;
    showNameAndAction();
    showMethodNote();
    applyDetectOpenPortalsMark();
    renderList();
  };
  setLocale(locale);
  void refreshPortalTabs();

  return {
    element: section,
    settingsElement: settingsSection,
    setLocale,
    setManualConfiguration: (parsed, text) => {
      manualConfiguration = parsed;
      appliedText = text ?? null;
      renderList();
    },
    setDetectOpenPortals: adoptDetectOpenPortals,
    setProviderCacheMaxAge: (value) => cacheAge.setValue(value),
    setAdministered: (next) => {
      marks = next;
      applyDetectOpenPortalsMark();
      renderList();
    },
    setSettings: (next) => {
      state = next === null ? unread() : loaded(next);
      renderList();
    },
    setUnreadable: (code) => {
      state = code === null ? unread() : failedRead(code);
      renderList();
    },
    setAuths: (next) => {
      auths = next;
      renderList();
      if (editing !== null) fillAccountChoices();
    },
    setRefreshes: (next) => {
      refreshes = next;
      renderList();
    },
    setBusy,
    setStatus,
    refreshPortalTabs,
    openRequestedPortal,
  };
};
