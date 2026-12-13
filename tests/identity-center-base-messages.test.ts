import { describe, expect, it } from "vitest";

import {
  validateIdentityCenterBaseRequest,
  validateIdentityCenterBaseResponse,
} from "../src/shared/identity-center-base-messages";

const BASE = {
  accountId: "111122223333",
  roleName: "ExampleAdmin",
  sessionName: "example-session",
};

describe("The signed-in identity message", () => {
  it("accepts only the exact read request", () => {
    const request = {
      protocolVersion: 1,
      requestId: "r1",
      type: "GET_IDENTITY_CENTER_BASE",
    };

    expect(validateIdentityCenterBaseRequest(request)).toEqual(request);
    expect(
      validateIdentityCenterBaseRequest({ ...request, payload: {} }),
    ).toBeNull();
    expect(
      validateIdentityCenterBaseRequest({ ...request, requestId: "" }),
    ).toBeNull();
  });

  it("accepts a base, null, or a refusal for the same request only", () => {
    expect(
      validateIdentityCenterBaseResponse(
        { protocolVersion: 1, requestId: "r1", ok: true, base: BASE },
        "r1",
      ),
    ).not.toBeNull();
    expect(
      validateIdentityCenterBaseResponse(
        { protocolVersion: 1, requestId: "r1", ok: true, base: null },
        "r1",
      ),
    ).not.toBeNull();
    expect(
      validateIdentityCenterBaseResponse(
        {
          protocolVersion: 1,
          requestId: "r1",
          ok: false,
          code: "UNSUPPORTED_SENDER",
        },
        "r1",
      ),
    ).not.toBeNull();
    expect(
      validateIdentityCenterBaseResponse(
        { protocolVersion: 1, requestId: "other", ok: true, base: null },
        "r1",
      ),
    ).toBeNull();
  });

  it("rejects a base with extra or malformed fields", () => {
    expect(
      validateIdentityCenterBaseResponse(
        {
          protocolVersion: 1,
          requestId: "r1",
          ok: true,
          base: { ...BASE, extra: true },
        },
        "r1",
      ),
    ).toBeNull();
    expect(
      validateIdentityCenterBaseResponse(
        {
          protocolVersion: 1,
          requestId: "r1",
          ok: true,
          base: { ...BASE, accountId: "not-an-account" },
        },
        "r1",
      ),
    ).toBeNull();
  });
});
