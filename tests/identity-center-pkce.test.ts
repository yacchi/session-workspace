import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  createPkceMaterial,
  identityCenterAuthorizeUrl,
  PKCE_VALUE_PATTERN,
} from "../src/domain/identity-center-pkce";
import { IDENTITY_CENTER_SCOPES } from "../src/domain/identity-center-authorization";

describe("Identity Center PKCE", () => {
  it("hashes the verifier string to create the challenge", async () => {
    const material = await createPkceMaterial();

    expect(material.codeChallenge).toBe(
      createHash("sha256").update(material.codeVerifier).digest("base64url"),
    );
  });

  it("creates independent base64url values", async () => {
    const first = await createPkceMaterial();
    const second = await createPkceMaterial();

    expect(first.codeVerifier).toMatch(PKCE_VALUE_PATTERN);
    expect(first.codeChallenge).toMatch(PKCE_VALUE_PATTERN);
    expect(first.state).toMatch(PKCE_VALUE_PATTERN);
    expect(first.state).not.toBe(first.codeVerifier);
    expect(second.codeVerifier).not.toBe(first.codeVerifier);
  });

  it("uses separate random values for the verifier and state", async () => {
    let call = 0;
    const lengths: number[] = [];
    const getRandomValues: Crypto["getRandomValues"] = (bytes) => {
      call += 1;
      lengths.push(bytes.byteLength);
      const view = new Uint8Array(
        bytes.buffer,
        bytes.byteOffset,
        bytes.byteLength,
      );
      view.forEach((_, index) => {
        view[index] = call === 1 ? index : 255 - index;
      });
      return bytes;
    };
    const crypto = { getRandomValues, subtle: globalThis.crypto.subtle };
    const material = await createPkceMaterial(crypto);
    const verifierBytes = Uint8Array.from({ length: 32 }, (_, index) => index);
    const stateBytes = Uint8Array.from(
      { length: 32 },
      (_, index) => 255 - index,
    );

    expect(material.codeVerifier).toBe(
      Buffer.from(verifierBytes).toString("base64url"),
    );
    expect(material.state).toBe(Buffer.from(stateBytes).toString("base64url"));
    expect(material.codeChallenge).toBe(
      createHash("sha256").update(material.codeVerifier).digest("base64url"),
    );
    expect(call).toBe(2);
    expect(lengths).toEqual([32, 32]);
  });

  it("builds the AWS authorize URL in the required order", () => {
    const url = identityCenterAuthorizeUrl({
      region: "ap-northeast-1",
      clientId: "example-client",
      redirectUri: "http://127.0.0.1:53682/oauth/callback",
      state: "S",
      codeChallenge: "C",
    });
    const parsed = new URL(url);

    expect([...parsed.searchParams.keys()]).toEqual([
      "response_type",
      "client_id",
      "redirect_uri",
      "state",
      "code_challenge_method",
      "scopes",
      "code_challenge",
    ]);
    expect(parsed.searchParams.get("response_type")).toBe("code");
    expect(parsed.searchParams.get("client_id")).toBe("example-client");
    expect(parsed.searchParams.get("redirect_uri")).toBe(
      "http://127.0.0.1:53682/oauth/callback",
    );
    expect(parsed.searchParams.get("scopes")).toBe(
      IDENTITY_CENTER_SCOPES.join(" "),
    );
    expect(parsed.searchParams.has("scope")).toBe(false);
    expect(parsed.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url).toContain(
      "redirect_uri=http%3A%2F%2F127.0.0.1%3A53682%2Foauth%2Fcallback",
    );
    expect(parsed.origin).toBe("https://oidc.ap-northeast-1.amazonaws.com");
    expect(parsed.pathname).toBe("/authorize");
  });

  it("rejects an invalid region", () => {
    expect(() =>
      identityCenterAuthorizeUrl({
        region: "not a region",
        clientId: "example-client",
        redirectUri: "http://127.0.0.1:53682/oauth/callback",
        state: "S",
        codeChallenge: "C",
      }),
    ).toThrow("Invalid Identity Center region");
  });
});
