import { describe, expect, it } from "vitest";
import {
  isAccessAttributeKey,
  parseSignedInUser,
  ssoPortalEndpoint,
  validateSignedInUser,
} from "../src/domain/identity-center-authorization";
import { FetchIdentityCenterProtocolTransport } from "../src/infrastructure/identity-center-transport";

const region = "ap-northeast-1";
const accessToken = "example-access-token";

const respond = (
  body: unknown,
  status = 200,
  contentType = "application/json; charset=utf-8",
): Response => {
  const raw = new TextEncoder().encode(
    typeof body === "string" ? body : JSON.stringify(body),
  );
  return {
    status,
    type: "basic",
    redirected: false,
    headers: new Headers({
      "content-type": contentType,
      "content-length": String(raw.byteLength),
    }),
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(raw);
        controller.close();
      },
    }),
  } as Response;
};

const readWith = async (response: () => Response) => {
  const calls: Array<[RequestInfo | URL, RequestInit | undefined]> = [];
  const transport = new FetchIdentityCenterProtocolTransport(
    async (input, init) => {
      calls.push([input, init]);
      return response();
    },
  );
  return {
    user: await transport.getSignedInUser({ region, accessToken }),
    calls,
  };
};

const full = {
  email: "user@example.com",
  subject: "subject-1",
  name: "Example User",
  preferredUsername: "example",
  givenName: "Example",
  familyName: "User",
  groups: ["11111111-2222-3333-4444-555555555555"],
  identityStoreUserId: "11111111-2222-3333-4444-555555555555",
  ssoInstanceId: "ssoins-1111",
  directoryType: "identity-center",
};

describe("reading who is signed in from the portal", () => {
  it("reads GET /user with the bearer token and keeps only the three fields", async () => {
    const { user, calls } = await readWith(() => respond(full));
    expect(user).toEqual({
      email: "user@example.com",
      name: "Example User",
      identityStoreUserId: "11111111-2222-3333-4444-555555555555",
      subject: "subject-1",
    });
    const [url, init] = calls[0]!;
    expect(url).toBe(`${ssoPortalEndpoint(region)}/user`);
    expect(init).toMatchObject({ method: "GET", credentials: "omit" });
    expect(init?.headers).toMatchObject({
      "x-amz-sso_bearer_token": accessToken,
    });
    expect(JSON.stringify(user)).not.toContain("groups");
  });

  it("falls back to subject for an email-shaped subject and to preferredUsername for the name", () => {
    expect(
      parseSignedInUser({
        subject: "user@example.com",
        preferredUsername: "example",
      }),
    ).toEqual({
      email: "user@example.com",
      name: "example",
      identityStoreUserId: null,
      subject: "user@example.com",
    });
  });

  it("does not present a subject that is not an email as an email", () => {
    expect(
      parseSignedInUser({ subject: "subject-1", name: "Example User" }),
    ).toEqual({
      email: null,
      name: "Example User",
      identityStoreUserId: null,
      subject: "subject-1",
    });
  });

  it.each([
    ["not an object", "[]"],
    ["null", "null"],
    ["empty object", "{}"],
    ["wrong types", '{"email":1,"name":{},"subject":[]}'],
    ["blank strings", '{"email":"  ","name":""}'],
    ["control characters", '{"name":"a\\u0000b"}'],
    ["too long", JSON.stringify({ name: "x".repeat(257) })],
  ])("returns null for %s", (_label, body) => {
    expect(parseSignedInUser(JSON.parse(body))).toBeNull();
  });

  it.each([401, 403, 404, 405, 500])(
    "returns null for status %s",
    async (status) => {
      expect((await readWith(() => respond(full, status))).user).toBeNull();
    },
  );

  it("returns null for a body that is not JSON or is not served as JSON", async () => {
    expect((await readWith(() => respond("not json"))).user).toBeNull();
    expect(
      (await readWith(() => respond(full, 200, "text/html"))).user,
    ).toBeNull();
  });

  it("returns null without throwing when the network fails or the region is invalid", async () => {
    const failing = new FetchIdentityCenterProtocolTransport(async () => {
      throw new Error("offline");
    });
    await expect(
      failing.getSignedInUser({ region, accessToken }),
    ).resolves.toBeNull();
    const calls = await readWith(() => respond(full));
    const transport = new FetchIdentityCenterProtocolTransport(async () =>
      respond(full),
    );
    await expect(
      transport.getSignedInUser({ region: "not a region", accessToken }),
    ).resolves.toBeNull();
    expect(calls.calls).toHaveLength(1);
  });
});

describe("signed-in user access attributes", () => {
  it("keeps only the attributes with a valid key and a non-empty value", () => {
    expect(
      parseSignedInUser({
        name: "A",
        awsAccessAttributes: { localpart: "user", dept: "", "bad key": "x" },
      }),
    ).toMatchObject({ awsAccessAttributes: { localpart: "user" } });
  });

  it("omits awsAccessAttributes when every value is empty", () => {
    expect(
      "awsAccessAttributes" in
        parseSignedInUser({
          name: "A",
          awsAccessAttributes: { a: "" },
        })!,
    ).toBe(false);
  });

  it("never stores reserved property names from the response", () => {
    const user = parseSignedInUser(
      JSON.parse(
        '{"name":"A","awsAccessAttributes":{"__proto__":"x","prototype":"y","constructor":"z","ok":"1"}}',
      ),
    );
    expect(user?.awsAccessAttributes).toEqual({ ok: "1" });
    expect(Object.getPrototypeOf(user?.awsAccessAttributes)).toBe(
      Object.prototype,
    );
  });

  it("keeps the first 32 attributes instead of rejecting the user", () => {
    const attributes = Object.fromEntries(
      Array.from({ length: 40 }, (_, index) => [`k${index}`, `v${index}`]),
    );
    const user = parseSignedInUser({
      name: "A",
      awsAccessAttributes: attributes,
    });
    expect(Object.keys(user?.awsAccessAttributes ?? {})).toEqual(
      Array.from({ length: 32 }, (_, index) => `k${index}`),
    );
  });

  it.each([
    ["an array", ["x"]],
    ["a string", "x"],
  ])("omits awsAccessAttributes when it is %s", (_label, value) => {
    const user = parseSignedInUser({ name: "A", awsAccessAttributes: value });
    expect("awsAccessAttributes" in user!).toBe(false);
  });

  it("omits subject when it is empty", () => {
    expect("subject" in parseSignedInUser({ name: "A", subject: "" })!).toBe(
      false,
    );
  });

  it("validates a record from an older build without the new keys", () => {
    expect(
      validateSignedInUser({
        email: "user@example.com",
        name: "A",
        identityStoreUserId: null,
      }),
    ).toBe(true);
  });

  it("validates the new keys when they are well formed", () => {
    expect(
      validateSignedInUser({
        email: "user@example.com",
        name: "A",
        identityStoreUserId: null,
        subject: "subject-1",
        awsAccessAttributes: { localpart: "user" },
      }),
    ).toBe(true);
  });

  it.each([
    ["empty attributes", { awsAccessAttributes: {} }],
    [
      "too many attributes",
      {
        awsAccessAttributes: Object.fromEntries(
          Array.from({ length: 33 }, (_, index) => [`k${index}`, "v"]),
        ),
      },
    ],
    ["invalid key", { awsAccessAttributes: { "bad key": "x" } }],
    ["untrimmed value", { awsAccessAttributes: { a: " x " } }],
    ["empty subject", { subject: "" }],
    ["non-string subject", { subject: 1 }],
    ["unknown key", { extra: "x" }],
  ])("rejects a record with %s", (_label, extra) => {
    expect(
      validateSignedInUser({
        email: "user@example.com",
        name: "A",
        identityStoreUserId: null,
        ...extra,
      }),
    ).toBe(false);
  });

  it.each([
    ["localpart", true],
    ["a:b", true],
    ["a".repeat(128), true],
    ["", false],
    ["a".repeat(129), false],
    ["a b", false],
    ["__proto__", false],
    ["constructor", false],
  ])("isAccessAttributeKey(%s) is %s", (key, expected) => {
    expect(isAccessAttributeKey(key)).toBe(expected);
  });
});
