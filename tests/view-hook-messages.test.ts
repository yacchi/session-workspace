import { describe, expect, it } from "vitest";

import {
  MAX_SCRIPT_INPUT_BYTES,
  MAX_SCRIPT_PROFILES,
  MAX_SCRIPT_SOURCE_BYTES,
} from "../src/domain/script";
import {
  validateScriptRequest,
  validateScriptResponse,
} from "../src/shared/script-messages";

const nonce = "0123456789abcdef";

const profile = {
  name: "dev-admin",
  label: "Dev admin",
  accountRef: "210987654321",
  accountName: "dev",
  roleName: "ExampleRole",
  tags: ["dev"],
  source: null,
  priority: null,
  region: null,
};

const context = {
  controls: { showAll: false },
  current: null,
  sessions: [],
  enterable: ["dev-admin"],
  tags: ["dev"],
  order: "name" as const,
  tagRules: [{ tag: "dev", listed: "always" as const }],
};

const describeRequest = (functionSource: string) => ({
  protocolVersion: 1 as const,
  nonce,
  type: "DESCRIBE_VIEW_HOOKS" as const,
  payload: { functionSource },
});

const runRequest = (
  functionSource: string,
  overrides: Record<string, unknown> = {},
) => ({
  protocolVersion: 1 as const,
  nonce,
  type: "RUN_VISIBLE_PROFILES" as const,
  payload: {
    functionSource,
    profiles: [profile],
    context,
    ...overrides,
  },
});

const controlsRequest = (
  functionSource: string,
  overrides: Record<string, unknown> = {},
) => ({
  protocolVersion: 1 as const,
  nonce,
  type: "RUN_CONTROLS" as const,
  payload: {
    functionSource,
    context,
    ...overrides,
  },
});

const response = (payload: unknown) => ({
  protocolVersion: 1 as const,
  nonce,
  type: "SCRIPT_RESULT" as const,
  payload,
});

describe("view-hook script requests", () => {
  it("accepts a described view-hook source and rejects invalid payloads", () => {
    const request = describeRequest("x");
    expect(validateScriptRequest(request)).toBe(request);
    expect(validateScriptRequest(describeRequest(""))).toBeNull();
    expect(
      validateScriptRequest({
        ...request,
        payload: { functionSource: "x", extra: true },
      }),
    ).toBeNull();
    expect(
      validateScriptRequest(
        describeRequest("x".repeat(MAX_SCRIPT_SOURCE_BYTES + 1)),
      ),
    ).toBeNull();
  });

  it("accepts a visible-profiles request only when its profiles, context, and size are valid", () => {
    const request = runRequest("const pipeline = [];");
    expect(validateScriptRequest(request)).toBe(request);
    expect(
      validateScriptRequest({
        ...request,
        payload: { ...request.payload, previousIni: "" },
      }),
    ).toBeNull();
    expect(
      validateScriptRequest({
        ...request,
        payload: {
          functionSource: request.payload.functionSource,
          profiles: [],
        },
      }),
    ).toBeNull();
    expect(
      validateScriptRequest({
        ...request,
        payload: {
          ...request.payload,
          profiles: [{ ...profile, extra: true }],
        },
      }),
    ).toBeNull();
    expect(
      validateScriptRequest({
        ...request,
        payload: { ...request.payload, profiles: [{ ...profile, tags: [1] }] },
      }),
    ).toBeNull();
    expect(
      validateScriptRequest({
        ...request,
        payload: {
          ...request.payload,
          context: { ...context, enterable: [1] },
        },
      }),
    ).toBeNull();
    expect(
      validateScriptRequest({
        ...request,
        payload: {
          ...request.payload,
          context: { ...context, extra: true },
        },
      }),
    ).toBeNull();
    for (const broken of [
      { tags: [1] },
      { order: "random" },
      { tagRules: [{ tag: "dev", listed: "never" }] },
      { tagRules: [{ tag: "dev", listed: "always", color: "#cc0000" }] },
    ])
      expect(
        validateScriptRequest({
          ...request,
          payload: {
            ...request.payload,
            context: { ...context, ...broken },
          },
        }),
      ).toBeNull();

    const oversizedProfiles = Array.from({ length: 4000 }, () => ({
      ...profile,
      label: "x".repeat(1100),
    }));
    expect(
      validateScriptRequest({
        ...request,
        payload: { ...request.payload, profiles: oversizedProfiles },
      }),
    ).toBeNull();

    const largeSourceRequest = runRequest("x".repeat(200 * 1024));
    expect(validateScriptRequest(largeSourceRequest)).toBe(largeSourceRequest);
  });

  it("accepts controls requests only with a valid context and bounded input", () => {
    const request = controlsRequest("x");
    expect(validateScriptRequest(request)).toBe(request);
    expect(
      validateScriptRequest(controlsRequest("x", { profiles: [profile] })),
    ).toBeNull();
    expect(
      validateScriptRequest(controlsRequest("x", { extra: true })),
    ).toBeNull();
    expect(
      validateScriptRequest(controlsRequest("x", { context: undefined })),
    ).toBeNull();
    expect(validateScriptRequest(controlsRequest(""))).toBeNull();
    expect(
      validateScriptRequest(
        controlsRequest("x".repeat(MAX_SCRIPT_SOURCE_BYTES + 1)),
      ),
    ).toBeNull();
    expect(
      validateScriptRequest(
        controlsRequest("x", {
          context: { ...context, enterable: [1] },
        }),
      ),
    ).toBeNull();
    expect(
      validateScriptRequest(
        controlsRequest("x", {
          context: { ...context, extra: true },
        }),
      ),
    ).toBeNull();
    expect(
      validateScriptRequest(
        controlsRequest("x", {
          context: { ...context, controls: { a: 1 } },
        }),
      ),
    ).toBeNull();

    const base = JSON.stringify({
      context: { ...context, enterable: [""] },
    }).length;
    const atLimit = controlsRequest("x".repeat(200 * 1024), {
      context: {
        ...context,
        enterable: ["x".repeat(MAX_SCRIPT_INPUT_BYTES - base)],
      },
    });
    expect(validateScriptRequest(atLimit)).toBe(atLimit);
    expect(
      validateScriptRequest(
        controlsRequest("x", {
          context: {
            ...context,
            enterable: ["x".repeat(MAX_SCRIPT_INPUT_BYTES - base + 1)],
          },
        }),
      ),
    ).toBeNull();
  });
});

describe("view-hook script responses", () => {
  it("accepts boolean view-hook capabilities and rejects the old controls shape", () => {
    const enabled = response({
      kind: "view-hooks",
      controls: true,
      visibleProfiles: true,
    });
    expect(validateScriptResponse(enabled, nonce)).toBe(enabled);
    const disabled = response({
      kind: "view-hooks",
      controls: false,
      visibleProfiles: false,
    });
    expect(validateScriptResponse(disabled, nonce)).toBe(disabled);

    const invalidPayloads = [
      {
        kind: "view-hooks",
        controls: [{ kind: "toggle", id: "showAll", label: "Show all" }],
        visibleProfiles: true,
      },
      { kind: "view-hooks", controls: null, visibleProfiles: false },
      { kind: "view-hooks", controls: {}, visibleProfiles: true },
      { kind: "view-hooks", controls: "yes", visibleProfiles: true },
      { kind: "view-hooks", controls: true, visibleProfiles: "yes" },
      { kind: "view-hooks", visibleProfiles: true },
      { kind: "view-hooks", controls: true },
      {
        kind: "view-hooks",
        controls: true,
        visibleProfiles: true,
        extra: true,
      },
    ];
    for (const payload of invalidPayloads) {
      expect(validateScriptResponse(response(payload), nonce)).toBeNull();
    }
    expect(
      validateScriptResponse(
        response({
          kind: "view-hooks",
          controls: true,
          visibleProfiles: true,
        }),
        "fedcba9876543210",
      ),
    ).toBeNull();
  });

  it("normalizes controls responses without mutating the input", () => {
    const input = response({
      kind: "controls",
      controls: [
        { kind: "toggle", id: "showAll", label: "  Show all  ", hint: "x" },
        {
          kind: "select",
          id: "scope",
          label: "Scope",
          options: [
            { value: "all", label: "All" },
            { value: "prod", label: "Prod" },
          ],
        },
      ],
    });
    const before = structuredClone(input);
    const result = validateScriptResponse(input, nonce);
    expect(result).toEqual({
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: {
        kind: "controls",
        controls: [
          { kind: "toggle", id: "showAll", label: "Show all", default: false },
          {
            kind: "select",
            id: "scope",
            label: "Scope",
            options: [
              { value: "all", label: "All" },
              { value: "prod", label: "Prod" },
            ],
            default: "all",
          },
        ],
      },
    });
    expect(result).not.toBe(input);
    expect(input).toEqual(before);
    expect(
      validateScriptResponse(
        response({ kind: "controls", controls: [] }),
        nonce,
      ),
    ).toEqual(response({ kind: "controls", controls: [] }));
  });

  it("rejects malformed controls responses", () => {
    const invalidPayloads = [
      {
        kind: "controls",
        controls: [
          { kind: "toggle", id: "same", label: "Same" },
          { kind: "toggle", id: "same", label: "Again" },
        ],
      },
      {
        kind: "controls",
        controls: [
          {
            kind: "select",
            id: "scope",
            label: "Scope",
            options: [
              { value: "all", label: "All" },
              { value: "prod", label: "Prod" },
            ],
            default: "none",
          },
        ],
      },
      { kind: "controls", controls: {} },
      { kind: "controls", controls: null },
      {
        kind: "controls",
        controls: Array.from({ length: 7 }, (_, index) => ({
          kind: "toggle",
          id: String.fromCharCode(97 + index),
          label: "Toggle",
        })),
      },
      { kind: "controls", controls: [], visibleProfiles: true },
      { kind: "controls" },
    ];
    for (const payload of invalidPayloads) {
      expect(validateScriptResponse(response(payload), nonce)).toBeNull();
    }
    expect(
      validateScriptResponse(
        response({
          kind: "controls",
          controls: [{ kind: "toggle", id: "showAll", label: "Show all" }],
        }),
        "fedcba9876543210",
      ),
    ).toBeNull();
  });

  it("accepts visible profile names as received and rejects malformed names", () => {
    const input = response({
      kind: "visible-profiles",
      names: ["dev-admin", "dev-admin"],
    });
    expect(validateScriptResponse(input, nonce)).toBe(input);
    expect(
      validateScriptResponse(
        response({ kind: "visible-profiles", names: [] }),
        nonce,
      ),
    ).not.toBeNull();
    const invalidPayloads = [
      { kind: "visible-profiles", names: [""] },
      { kind: "visible-profiles", names: ["x".repeat(513)] },
      { kind: "visible-profiles", names: [{ name: "dev-admin" }] },
      {
        kind: "visible-profiles",
        names: Array.from(
          { length: MAX_SCRIPT_PROFILES + 1 },
          () => "dev-admin",
        ),
      },
      { kind: "visible-profiles", names: [], extra: true },
    ];
    for (const payload of invalidPayloads) {
      expect(validateScriptResponse(response(payload), nonce)).toBeNull();
    }
  });
});
