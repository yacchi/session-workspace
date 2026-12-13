import { webcrypto } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  signStsPost,
  WebCryptoSigV4Gateway,
} from "../src/infrastructure/sigv4";

// SIGNING THE ONE REQUEST THAT TURNS CREDENTIALS INTO MORE CREDENTIALS.
//
// `AssumeRole` is how a profile's own `role_arn` becomes a session, so what is
// signed here is the reader's ability to be somebody in AWS. It was the least
// covered thing in the extension that carries a secret.
//
// A signature is either right or it is a 403, and a test cannot tell which by
// re-deriving it — that would be the implementation checking itself. So these
// pin the two things that CAN be checked independently: the request is refused
// before anything is signed when the endpoint or the credentials are not what
// they must be, and the secret never appears in what comes back.

const gateway = new WebCryptoSigV4Gateway(
  webcrypto.subtle as unknown as SubtleCrypto,
);

const credentials = {
  accessKeyId: "AKIAEXAMPLE",
  secretAccessKey: "s3cret-material-that-must-not-leak",
  sessionToken: "token-material-that-must-not-leak",
};
const input = {
  region: "ap-northeast-1",
  credentials,
  url: new URL("https://sts.ap-northeast-1.amazonaws.com/"),
  body: "Action=AssumeRole&Version=2011-06-15&RoleArn=arn%3Aaws%3Aiam%3A%3A222222222222%3Arole%2FTarget&RoleSessionName=arw",
  now: new Date("2026-08-24T02:03:04Z"),
};

describe("Signing an AssumeRole", () => {
  it("names the scope, the signed headers and the date AWS will check", async () => {
    const signed = await signStsPost(input, gateway);

    expect(signed.url).toBe("https://sts.ap-northeast-1.amazonaws.com/");
    expect(signed.headers["x-amz-date"]).toBe("20260824T020304Z");
    expect(signed.headers.authorization).toContain(
      "Credential=AKIAEXAMPLE/20260824/ap-northeast-1/sts/aws4_request",
    );
    // The four headers that were signed, in the order the canonical request
    // put them. AWS recomputes from this list, so it is part of the contract.
    expect(signed.headers.authorization).toContain(
      "SignedHeaders=content-type;host;x-amz-date;x-amz-security-token",
    );
    expect(signed.headers.authorization).toMatch(/Signature=[0-9a-f]{64}$/);
  });

  // The signature covers the body. Two different requests must not be able to
  // carry the same one — that is the whole reason the payload is hashed into it.
  it("signs the body, so a different body is a different signature", async () => {
    const first = await signStsPost(input, gateway);
    const second = await signStsPost(
      { ...input, body: `${input.body}&DurationSeconds=3600` },
      gateway,
    );

    expect(first.headers.authorization).not.toBe(second.headers.authorization);
  });

  it("is a different signature in a different region, and at a different time", async () => {
    const base = await signStsPost(input, gateway);
    const elsewhere = await signStsPost(
      {
        ...input,
        region: "us-east-1",
        url: new URL("https://sts.us-east-1.amazonaws.com/"),
      },
      gateway,
    );
    const later = await signStsPost(
      { ...input, now: new Date("2026-08-24T02:03:05Z") },
      gateway,
    );

    expect(base.headers.authorization).not.toBe(
      elsewhere.headers.authorization,
    );
    expect(base.headers.authorization).not.toBe(later.headers.authorization);
  });

  // The secret key material is what makes the signature; it is never what the
  // signature is made OF. Nothing that goes on the wire may contain it.
  it("puts the secret nowhere in what it returns", async () => {
    const signed = await signStsPost(input, gateway);

    const everything = JSON.stringify(signed);
    expect(everything).not.toContain(credentials.secretAccessKey);
    // The session token IS sent — AWS requires it — but the secret key is not,
    // and neither is the `AWS4` prefixed form the signing key is derived from.
    expect(everything).toContain(credentials.sessionToken);
    expect(everything).not.toContain(`AWS4${credentials.secretAccessKey}`);
  });

  // REFUSED BEFORE ANYTHING IS SIGNED. A signature is a statement about who is
  // asking, so the endpoint it is aimed at is not something to be lenient with:
  // plaintext, or credentials embedded in the URL, would send the reader's
  // session token somewhere they did not choose.
  it("refuses an endpoint or a credential set it should not sign for", async () => {
    const refusals: Array<Partial<typeof input>> = [
      { url: new URL("http://sts.ap-northeast-1.amazonaws.com/") },
      { url: new URL("https://who:secret@sts.ap-northeast-1.amazonaws.com/") },
      { credentials: { ...credentials, accessKeyId: "" } },
      { credentials: { ...credentials, secretAccessKey: "" } },
      { credentials: { ...credentials, sessionToken: "" } },
    ];

    for (const change of refusals)
      await expect(
        signStsPost({ ...input, ...change }, gateway),
      ).rejects.toThrow("Invalid signing endpoint");
  });
});
