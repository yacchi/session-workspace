import { describe, expect, it } from "vitest";
import {
  validateConsoleRenewalNoticeRequest,
  validateSwitchRoleContentDiagnosticRequest,
  validateConsoleObservationResult,
  validateSessionResponse,
  validateContentResponse,
  validateElevationResponse,
  validateSwitchRoleContentResponse,
  validateSwitchRoleSubmitEvidenceRequest,
  validateElevationRequest,
  validateRequest,
  validateSessionRequest,
  validateSessionWorkspaceRequest,
  ELEVATION_PROTOCOL_VERSION,
  SESSION_WORKSPACE_PROTOCOL_VERSION,
  validateSwitchRoleContentRequest,
} from "../src/shared/messages";

const preparation = {
  transitionId: "transition",
  sourceProfileName: null,
  sourceIdentitySlotKey: null,
  sourceAccountRef: null,
  sourceRoleName: null,
  accountRef: "222222222222",
  roleName: "WorkingRole",
  displayName: null,
  color: null,
  locale: "en" as const,
};

// WHICH KEYS, NOT HOW MANY — for the requests the page and the popup send.
//
// These were checked by counting: `Object.keys(value.payload).length === 2`.
// The count is now derived from the type, and the cases below are the ones a
// count cannot see: the same number of keys, spelled differently.
describe("the request envelopes", () => {
  it("accepts exactly the fields the type declares", () => {
    expect(
      validateRequest({
        protocolVersion: 1,
        requestId: "r",
        type: "GET_ACTIVE_CONFIGURATION",
        payload: {},
      }),
    ).not.toBeNull();
    expect(
      validateSessionWorkspaceRequest({
        protocolVersion: SESSION_WORKSPACE_PROTOCOL_VERSION,
        requestId: "r",
        windowId: 11,
        type: "GET_SESSION_WORKSPACE",
        payload: {},
      }),
    ).not.toBeNull();
    // THE WINDOW IS NOT OPTIONAL, and neither is the version that carries it.
    // A popup that names no window is not read as if it had named the regular
    // one; there is no reading of it.
    expect(
      validateSessionWorkspaceRequest({
        protocolVersion: SESSION_WORKSPACE_PROTOCOL_VERSION,
        requestId: "r",
        type: "GET_SESSION_WORKSPACE",
        payload: {},
      }),
    ).toBeNull();
    expect(
      validateSessionWorkspaceRequest({
        protocolVersion: 1,
        requestId: "r",
        windowId: 11,
        type: "GET_SESSION_WORKSPACE",
        payload: {},
      }),
    ).toBeNull();
    // A window number Chrome never issues, and one hidden in a spare key. The
    // envelope is exact, so the extra key takes the whole request with it.
    expect(
      validateSessionWorkspaceRequest({
        protocolVersion: SESSION_WORKSPACE_PROTOCOL_VERSION,
        requestId: "r",
        windowId: 0,
        type: "GET_SESSION_WORKSPACE",
        payload: {},
      }),
    ).toBeNull();
    expect(
      validateSessionWorkspaceRequest({
        protocolVersion: SESSION_WORKSPACE_PROTOCOL_VERSION,
        requestId: "r",
        windowId: 11,
        incognito: false,
        type: "GET_SESSION_WORKSPACE",
        payload: {},
      }),
    ).toBeNull();
    // The content scripts' envelope is untouched by all of that: it names no
    // window because a content script has none to name.
    expect(
      validateSessionRequest({
        protocolVersion: 1,
        requestId: "r",
        type: "CONSOLE_OBSERVATION_REQUEST",
        payload: {},
      }),
    ).not.toBeNull();
    // And it is no longer a way in for the three the popup sends.
    expect(
      validateSessionRequest({
        protocolVersion: 1,
        requestId: "r",
        type: "GET_SESSION_WORKSPACE",
        payload: {},
      }),
    ).toBeNull();
    expect(
      validateElevationRequest({
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "r",
        windowId: 11,
        type: "START_DIRECT_SWITCH",
        payload: { targetProfileName: "b" },
      }),
    ).not.toBeNull();
    expect(
      validateElevationRequest({
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "r",
        type: "START_DIRECT_SWITCH",
        payload: { targetProfileName: "b" },
      }),
    ).toBeNull();
  });

  it("refuses the right number of the wrong keys", () => {
    // Two keys, as the type allows — but one of them is not one it named.
    expect(
      validateElevationRequest({
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "r",
        windowId: 11,
        type: "START_DIRECT_SWITCH",
        payload: { targetProfileName: "a", otherProfileName: "b" },
      }),
    ).toBeNull();
    // One key, and it is not `targetProfileName`.
    expect(
      validateElevationRequest({
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "r",
        windowId: 11,
        type: "START_DIRECT_SWITCH",
        payload: { sourceProfileName: "a" },
      }),
    ).toBeNull();
    // One key, and it is not `rawIni`.
    expect(
      validateRequest({
        protocolVersion: 1,
        requestId: "r",
        type: "ACTIVATE_MANUAL_CONFIGURATION",
        payload: { ini: "[profile a]\n" },
      }),
    ).toBeNull();
  });

  it("refuses a payload that grew a field, including an empty one", () => {
    expect(
      validateRequest({
        protocolVersion: 1,
        requestId: "r",
        type: "GET_ACTIVE_CONFIGURATION",
        payload: { extra: true },
      }),
    ).toBeNull();
    expect(
      validateSessionRequest({
        protocolVersion: 1,
        requestId: "r",
        type: "GET_SESSION_WORKSPACE",
        payload: { extra: true },
      }),
    ).toBeNull();
    expect(
      validateElevationRequest({
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "r",
        windowId: 11,
        type: "START_DIRECT_SWITCH",
        payload: { targetProfileName: "b", extra: true },
      }),
    ).toBeNull();
  });

  it("refuses an envelope with a key beside the declared ones", () => {
    expect(
      validateElevationRequest({
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "r",
        windowId: 11,
        type: "START_DIRECT_SWITCH",
        payload: { targetProfileName: "a" },
        extra: true,
      }),
    ).toBeNull();
  });

  // The two the content script receives. Ten fields and six, which is exactly
  // the kind of number nobody checks by eye.
  it("holds the content-script payloads to their declared fields", () => {
    expect(
      validateSwitchRoleContentRequest({
        protocolVersion: 1,
        requestId: "r",
        type: "PREPARE_SWITCH_ROLE_FORM",
        payload: preparation,
      }),
    ).not.toBeNull();
    // Every declared field valid, and one more beside them. Only the key set
    // sees this: each field check below passes.
    expect(
      validateSwitchRoleContentRequest({
        protocolVersion: 1,
        requestId: "r",
        type: "PREPARE_SWITCH_ROLE_FORM",
        payload: { ...preparation, language: "en" },
      }),
    ).toBeNull();
  });

  // Every declared field valid, plus one more. Only the key set sees it.
  it("refuses a page message that carries one field too many", () => {
    expect(
      validateConsoleRenewalNoticeRequest({
        protocolVersion: 1,
        requestId: "r",
        type: "SHOW_CONSOLE_RENEWAL_NOTICE",
        payload: { profileName: "target", seconds: 30, message: "hello" },
      }),
    ).toBeNull();
    expect(
      validateSwitchRoleContentDiagnosticRequest({
        protocolVersion: 1,
        requestId: "r",
        type: "SWITCH_ROLE_CONTENT_DIAGNOSTIC",
        payload: {
          transitionId: "transition",
          code: "FORM_NOT_FOUND",
          failureCode: null,
          field: null,
          formFound: false,
          note: "anything",
        },
      }),
    ).toBeNull();
  });

  // A CASE THAT USED TO BE HERE: the answer a Console page sent back to a
  // switch it had posted. Both the switch and the answer belonged to the
  // single-session protocol and are gone with it
  // (`spec/single-session-の畳み方.md`) — the worker no longer sends a Console
  // page anything it has to answer.

  it("refuses evidence and labels that carry a field beside the declared ones", () => {
    const evidence = {
      transitionId: "transition",
      valid: true as const,
      sourceIdentitySlotKey: null,
      failureCode: null,
    };
    expect(
      validateSwitchRoleSubmitEvidenceRequest({
        protocolVersion: 1,
        requestId: "r",
        type: "SWITCH_ROLE_SUBMIT_EVIDENCE",
        payload: evidence,
      }),
    ).not.toBeNull();
    expect(
      validateSwitchRoleSubmitEvidenceRequest({
        protocolVersion: 1,
        requestId: "r",
        type: "SWITCH_ROLE_SUBMIT_EVIDENCE",
        payload: { ...evidence, observedAt: 1 },
      }),
    ).toBeNull();

    // Labels ride inside a session request, and each one is checked the same
    // way: a page may not attach anything the projection does not declare.
    const label = {
      identitySlotKey: "console.aws.amazon.com|target",
      profileName: "target",
      color: null,
      matchKind: "confirmed" as const,
      emphasis: "none" as const,
      configurationRevision: 1,
    };
    const labelled = (labels: unknown[]) => ({
      protocolVersion: 1,
      requestId: "r",
      type: "APPLY_SESSION_LABELS",
      payload: {
        enhancements: {
          headerTint: true,
          quietSignOut: true,
          renewalNotice: true,
          japaneseMenuFit: false,
          tabGrouping: false,
          sessionChooserNames: true,
          signedOutDialogGuard: true,
          resumePrompt: true,
        },
        labels,
        configurationRevision: 1,
      },
    });
    expect(validateSessionRequest(labelled([label]))).not.toBeNull();
    expect(
      validateSessionRequest(labelled([{ ...label, tooltip: "x" }])),
    ).toBeNull();
  });

  // The content script's answer. Two shapes of `result`, and a third shape for
  // the refusal — each with its own fields.
  it("holds the content script's answer to one shape of result", () => {
    const prepared = {
      kind: "prepared" as const,
      sourceIdentitySlotKey: null,
      displayFilled: true,
      colorFilled: false,
    };
    expect(
      validateSwitchRoleContentResponse(
        { protocolVersion: 1, requestId: "r", ok: true, result: prepared },
        "r",
      ),
    ).not.toBeNull();
    expect(
      validateSwitchRoleContentResponse(
        {
          protocolVersion: 1,
          requestId: "r",
          ok: true,
          result: { ...prepared, note: "anything" },
        },
        "r",
      ),
    ).toBeNull();
    // `ok: true` with a `code` beside the result: four keys, wrong shape.
    expect(
      validateSwitchRoleContentResponse(
        {
          protocolVersion: 1,
          requestId: "r",
          ok: true,
          code: "FORM_STALE",
        },
        "r",
      ),
    ).toBeNull();
  });

  // What the Console page reports about itself. Three kinds, one, two and two
  // keys — a count sees no difference between "unsupported plus a code" and
  // "unsupported plus anything else".
  it("holds an observation to the kind it declares", () => {
    expect(
      validateConsoleObservationResult({ kind: "temporarilyUnavailable" }),
    ).toBe(true);
    expect(
      validateConsoleObservationResult({
        kind: "temporarilyUnavailable",
        code: "UNSUPPORTED_HOST",
      }),
    ).toBe(false);
    expect(
      validateConsoleObservationResult({
        kind: "unsupported",
        code: "UNSUPPORTED_HOST",
      }),
    ).toBe(true);
    expect(
      validateConsoleObservationResult({
        kind: "unsupported",
        detail: "UNSUPPORTED_HOST",
      }),
    ).toBe(false);
  });

  // The worker's own answer to the popup. `ok: true` carries a workspace and
  // no code; `ok: false` carries both, with the workspace always null.
  it("holds the session response to one branch", () => {
    expect(
      validateSessionResponse({
        protocolVersion: SESSION_WORKSPACE_PROTOCOL_VERSION,
        requestId: "r",
        ok: true,
        workspace: null,
      }),
    ).not.toBeNull();
    expect(
      validateSessionResponse({
        protocolVersion: SESSION_WORKSPACE_PROTOCOL_VERSION,
        requestId: "r",
        ok: true,
        workspace: null,
        code: "MESSAGE_INVALID",
      }),
    ).toBeNull();
    expect(
      validateSessionResponse({
        protocolVersion: SESSION_WORKSPACE_PROTOCOL_VERSION,
        requestId: "r",
        ok: false,
        workspace: null,
        code: "MESSAGE_INVALID",
      }),
    ).not.toBeNull();
  });
});

// THE WORKSPACE THE WORKER ACTUALLY SENDS.
//
// Measured on a real browser 2026-08-23, not written from the validator: the
// popup answered "セッションを観測できません" to a workspace the worker had built
// correctly and answered in 304 ms. Two lists had drifted from
// `SessionWorkspaceSummary` — the workspace was missing `canReturnToBasis`, and
// a session entry was checked with `Object.keys(session).length === 4` while
// the type has five — so EVERY workspace response was rejected, on every
// Console, and the whole disclosure that holds the multi-session control was
// dead in the product with the suite green.
//
// It stayed invisible because the section's own tests hand it a response
// directly. Nothing between the worker's shape and the popup's reading of it
// was ever checked, which is what this is.
describe("the workspace the popup is answered with", () => {
  const workspace = {
    canReturnToBasis: true,
    awsReportedSessionCount: 1,
    observedTabCount: 14,
    trackedSessionCount: 4,
    multiSessionState: "disabled" as const,
    canAddIdentity: false,
    capacity: "available" as const,
    sessions: [
      {
        accountId: "222222222222",
        principal: "arn:aws:sts::222222222222:assumed-role/WorkingRole/who",
        tabCount: 14,
        // Which of these the reader is looking at — a fact about their window,
        // carried per row so the list can say it and the way back to the basis
        // can be decided from the same answer.
        here: true,
        presence: "listed" as const,
        label: {
          profileName: "working",
          matchKind: "confirmed" as const,
          color: "#c0392b",
          emphasis: "none" as const,
          configurationRevision: 42,
        },
      },
    ],
  };
  const responseWith = (value: unknown) => ({
    protocolVersion: SESSION_WORKSPACE_PROTOCOL_VERSION,
    requestId: "r",
    ok: true,
    workspace: value,
  });

  it("is accepted with every field the worker puts in it", () => {
    expect(validateSessionResponse(responseWith(workspace))).not.toBeNull();
  });

  it("is refused when a field the type does not name is added", () => {
    expect(
      validateSessionResponse(responseWith({ ...workspace, invented: true })),
    ).toBeNull();
    expect(
      validateSessionResponse(
        responseWith({
          ...workspace,
          sessions: [{ ...workspace.sessions[0], invented: true }],
        }),
      ),
    ).toBeNull();
  });

  it("is refused when a field the type names is missing", () => {
    const withoutBasis: Record<string, unknown> = { ...workspace };
    delete withoutBasis.canReturnToBasis;
    expect(validateSessionResponse(responseWith(withoutBasis))).toBeNull();
    const withoutPresence: Record<string, unknown> = {
      ...workspace.sessions[0],
    };
    delete withoutPresence.presence;
    expect(
      validateSessionResponse(
        responseWith({ ...workspace, sessions: [withoutPresence] }),
      ),
    ).toBeNull();
  });
});

// THE LAST OF THE COUNTED KEY SETS.
//
// Be clear about what these do and do not prove. The failure a count actually
// dies of — a field added to the type while the number stays behind — cannot be
// written as a test today: it is a defect that does not exist yet, and what
// stops it is the COMPILER, because `keysOf<T>` must name every key of `T`. On
// 2026-08-23 that failure was real: a session entry checked as `length === 4`
// against a type with five, and every workspace response in the product
// rejected because of it.
//
// What these pin is the exactness itself — every declared field valid plus one
// more, and one branch's field beside another branch's — so a later
// simplification cannot quietly widen what a page may send. One of them found
// a live hole: `{ ok: false, appliedRevision }` was taken as a page having
// applied a configuration revision, because three branches four keys wide are
// what a count cannot tell apart.
describe("the shapes a page and the popup are answered with", () => {
  const identity = {
    accountId: "222222222222",
    accountName: null,
    principal: "arn:aws:iam::222222222222:role/Working",
  };
  const row = {
    slotKey: "console.aws.amazon.com|slot-a",
    identity,
    isCurrent: true,
    expiresAt: null,
  };
  const observation = (rows: unknown[]) => ({
    protocolVersion: 1,
    requestId: "r",
    ok: true,
    result: {
      kind: "supported",
      value: {
        adapterVersion: 1,
        observedAt: 1,
        current: rows[0] ?? null,
        otherSessions: rows.slice(1),
        awsReportedSessionCount: rows.length,
        canAddIdentity: true,
        multiSessionState: "enabled",
        enumerated: false,
        diagnostics: [],
      },
    },
  });

  it("takes the session row a page is allowed to state", () => {
    expect(validateContentResponse(observation([row]), "r")).not.toBeNull();
  });

  it("refuses a session row carrying a field the page may not state", () => {
    // `sessionId` is a real field of the domain row — only AWS's list fills it,
    // and a page that sent one would be believed over AWS. Same key count as a
    // valid identity beside it, so only the key set sees this.
    expect(
      validateContentResponse(observation([{ ...row, sessionId: "s-1" }]), "r"),
    ).toBeNull();
    expect(
      validateContentResponse(
        observation([{ ...row, identity: { ...identity, alias: "x" } }]),
        "r",
      ),
    ).toBeNull();
  });

  it("refuses an identity missing a field the type names", () => {
    const partial: Record<string, unknown> = { ...identity };
    delete partial.principal;
    expect(
      validateContentResponse(
        observation([{ ...row, identity: partial }]),
        "r",
      ),
    ).toBeNull();
  });

  // Three branches, all four keys wide. A count cannot tell them apart, so it
  // could not stop one branch's field appearing beside another's.
  it("holds a content answer to one branch of its shape", () => {
    const base = { protocolVersion: 1, requestId: "r" };
    expect(
      validateContentResponse({ ...base, ok: true, appliedRevision: 3 }, "r"),
    ).not.toBeNull();
    expect(
      validateContentResponse(
        { ...base, ok: false, code: "MESSAGE_INVALID" },
        "r",
      ),
    ).not.toBeNull();
    // Four keys, and the branch it names does not have `appliedRevision`.
    expect(
      validateContentResponse({ ...base, ok: false, appliedRevision: 3 }, "r"),
    ).toBeNull();
  });

  const elevation = {
    protocolVersion: ELEVATION_PROTOCOL_VERSION,
    requestId: "r",
    ok: true,
    transition: {
      transitionId: "t-1",
      state: "switch_submitted",
      targetProfileName: "working",
      openedConsoleTab: false,
    },
  };

  it("takes the elevation answer the worker sends", () => {
    expect(validateElevationResponse(elevation)).not.toBeNull();
  });

  it("refuses an elevation answer with a field beside the declared ones", () => {
    expect(validateElevationResponse({ ...elevation, extra: 1 })).toBeNull();
    expect(
      validateElevationResponse({
        ...elevation,
        transition: { ...elevation.transition, extra: 1 },
      }),
    ).toBeNull();
    expect(
      validateElevationResponse({
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "r",
        ok: false,
        code: "MESSAGE_INVALID",
        transition: null,
        extra: 1,
      }),
    ).toBeNull();
  });

  it("refuses an elevation transition missing a field the type names", () => {
    const partial: Record<string, unknown> = { ...elevation.transition };
    delete partial.openedConsoleTab;
    expect(
      validateElevationResponse({ ...elevation, transition: partial }),
    ).toBeNull();
  });

  it("refuses a session label carrying one field too many", () => {
    const workspace = {
      canReturnToBasis: false,
      awsReportedSessionCount: 1,
      observedTabCount: 1,
      trackedSessionCount: 1,
      multiSessionState: "enabled" as const,
      canAddIdentity: true,
      capacity: "available" as const,
      sessions: [
        {
          accountId: "222222222222",
          principal: null,
          tabCount: 1,
          presence: "listed" as const,
          label: {
            profileName: "working",
            matchKind: "confirmed" as const,
            color: null,
            emphasis: "none" as const,
            configurationRevision: 1,
            extra: 1,
          },
        },
      ],
    };
    expect(
      validateSessionResponse({
        protocolVersion: 1,
        requestId: "r",
        ok: true,
        workspace,
      }),
    ).toBeNull();
  });
});
