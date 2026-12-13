import { toBase64Url } from "./base64url";
import {
  IDENTITY_CENTER_SCOPES,
  oidcEndpoint,
} from "./identity-center-authorization";

export interface PkceMaterial {
  codeVerifier: string;
  codeChallenge: string;
  state: string;
}

export const PKCE_VALUE_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const createPkceMaterial = async (
  crypto: Pick<Crypto, "getRandomValues" | "subtle"> = globalThis.crypto,
): Promise<PkceMaterial> => {
  const verifierBytes = new Uint8Array(32);
  crypto.getRandomValues(verifierBytes);
  const codeVerifier = toBase64Url(verifierBytes);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(codeVerifier),
  );
  const codeChallenge = toBase64Url(new Uint8Array(digest));
  const stateBytes = new Uint8Array(32);
  crypto.getRandomValues(stateBytes);
  const state = toBase64Url(stateBytes);
  return { codeVerifier, codeChallenge, state };
};

export const identityCenterAuthorizeUrl = (input: {
  region: string;
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string => {
  const endpoint = oidcEndpoint(input.region);
  const params = new URLSearchParams();
  params.append("response_type", "code");
  params.append("client_id", input.clientId);
  params.append("redirect_uri", input.redirectUri);
  params.append("state", input.state);
  params.append("code_challenge_method", "S256");
  params.append("scopes", IDENTITY_CENTER_SCOPES.join(" "));
  params.append("code_challenge", input.codeChallenge);
  return `${endpoint}/authorize?${params.toString()}`;
};
